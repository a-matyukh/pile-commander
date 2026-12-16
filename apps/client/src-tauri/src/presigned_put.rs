use std::collections::HashMap;
use std::error::Error;
use std::sync::Mutex;
use std::time::Duration;

use bytes::Bytes;
use tauri::async_runtime::{self, JoinHandle};
use tauri::ipc::{InvokeBody, Request};
use tauri::State;
use tokio::sync::mpsc;

/// Hosts of the presigned PUT URLs the backend issues (Backblaze B2): the
/// US bucket it used first and the EU bucket it moves to. Both stay listed
/// until the move is done, so installed desktops keep uploading whichever
/// the backend is set to. Anything else is refused: these commands are a
/// raw byte pipe, not a general HTTP client.
const STORAGE_HOSTS: [&str; 2] = ["s3.us-east-005.backblazeb2.com", "s3.eu-central-003.backblazeb2.com"];

/// Cloudflare R2 presigned URLs: `<account>.r2.cloudflarestorage.com`, with
/// the bucket either in the path or as one more label, and jurisdiction
/// buckets under `<account>.eu.` / `<account>.fedramp.`. Accepted ahead of
/// any move, so installed desktops can upload there the day the backend
/// starts issuing such URLs. Any R2 account matches, the same exposure as
/// the B2 hosts above, which every B2 customer in that region shares.
const R2_HOST_SUFFIX: &str = ".r2.cloudflarestorage.com";

/// Our files Worker (apps/files-worker; `FILES_ORIGINS` in
/// src/services/desktop/csp.ts): the backend may hand out upload links on it
/// for networks that block the storage. It is our own address and takes a
/// write only into the staging area under a signed size, so the bucket
/// pinning below does not apply to it.
const FILES_HOSTS: [&str; 1] = ["files.pile-commander.net"];

fn is_storage_host(host: &str) -> bool {
    STORAGE_HOSTS.contains(&host)
        || host
            .strip_suffix(R2_HOST_SUFFIX)
            .is_some_and(|account| !account.is_empty() && account.split('.').all(|label| !label.is_empty()))
}

/// How long one chunk (or the final response) may wait before the upload is
/// treated as stalled. Connect and per-chunk waits are bounded; the whole
/// upload is not, since a large file on a slow link legitimately takes long.
const STALL_TIMEOUT: Duration = Duration::from_secs(60);

/// Prefix of a failure to reach storage at all. Nothing was sent, so the
/// caller may safely start the same upload again.
const CONNECT_FAILED: &str = "blob upload could not connect";

fn error_chain(err: &dyn Error) -> String {
    let mut message = err.to_string();
    let mut source = err.source();
    while let Some(inner) = source {
        message.push_str(": ");
        message.push_str(&inner.to_string());
        source = inner.source();
    }
    message
}

struct Upload {
    chunks: mpsc::Sender<Bytes>,
    task: JoinHandle<Result<(), String>>,
}

#[derive(Default)]
struct UploadsInner {
    next_id: u32,
    active: HashMap<u32, Upload>,
    /// one client for every upload: its pool keeps connections alive, so a
    /// copy of hundreds of files does not pay a TCP + TLS handshake per file
    client: Option<reqwest::Client>,
}

/// Uploads in flight, keyed by the id `put_presigned_start` hands out.
#[derive(Default)]
pub struct Uploads(Mutex<UploadsInner>);

impl Uploads {
    fn client(&self) -> Result<reqwest::Client, String> {
        let mut inner = self.0.lock().unwrap();
        if let Some(client) = &inner.client {
            return Ok(client.clone());
        }
        let client = build_client()?;
        inner.client = Some(client.clone());
        Ok(client)
    }

    fn insert(&self, upload: Upload) -> u32 {
        let mut inner = self.0.lock().unwrap();
        inner.next_id = inner.next_id.wrapping_add(1);
        let id = inner.next_id;
        inner.active.insert(id, upload);
        id
    }

    fn sender(&self, id: u32) -> Option<mpsc::Sender<Bytes>> {
        self.0
            .lock()
            .unwrap()
            .active
            .get(&id)
            .map(|upload| upload.chunks.clone())
    }

    fn remove(&self, id: u32) -> Option<Upload> {
        self.0.lock().unwrap().active.remove(&id)
    }
}

/// The storage this build uploads to, from `PILE_STORAGE_URLS` at compile
/// time (release.yml): one or more URL prefixes separated by commas, each
/// ending with the bucket — `https://s3.us-east-005.backblazeb2.com/<bucket>/`.
/// With it set, a presigned URL anywhere else is refused, so these commands
/// cannot carry bytes to another customer's bucket on the same host. Unset
/// (a local build without it), the host rules above decide alone. Before
/// the storage moves, a release must list the new prefix here.
const STORAGE_URLS: Option<&str> = option_env!("PILE_STORAGE_URLS");

/// The prefixes of `list`, each a valid https URL ending with `/`.
fn storage_prefixes(list: Option<&str>) -> Vec<String> {
    list.unwrap_or_default()
        .split(',')
        .map(str::trim)
        .filter(|prefix| !prefix.is_empty())
        .filter_map(|prefix| {
            let mut url = reqwest::Url::parse(prefix).ok()?;
            if url.scheme() != "https" || url.query().is_some() || url.fragment().is_some() {
                return None;
            }
            // a bare host would pin nothing: the bucket is the first path part
            if url.path().trim_matches('/').is_empty() {
                return None;
            }
            if !url.path().ends_with('/') {
                let path = format!("{}/", url.path());
                url.set_path(&path);
            }
            Some(url.to_string())
        })
        .collect()
}

fn storage_url_with(url: &str, list: Option<&str>) -> Result<reqwest::Url, String> {
    let refused = || "upload url is not the storage endpoint".to_string();
    let parsed = reqwest::Url::parse(url).map_err(|error| error.to_string())?;
    if parsed.scheme() == "https" && parsed.host_str().is_some_and(|host| FILES_HOSTS.contains(&host)) {
        return Ok(parsed);
    }
    if parsed.scheme() != "https" || !parsed.host_str().is_some_and(is_storage_host) {
        return Err(refused());
    }
    let listed = list.is_some_and(|list| !list.trim().is_empty());
    if listed {
        // a list with no usable prefix refuses everything rather than
        // falling back to "any bucket"
        let prefixes = storage_prefixes(list);
        if !prefixes
            .iter()
            .any(|prefix| parsed.as_str().starts_with(prefix.as_str()))
        {
            return Err(refused());
        }
    }
    Ok(parsed)
}

fn storage_url(url: &str) -> Result<reqwest::Url, String> {
    storage_url_with(url, STORAGE_URLS)
}

fn build_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .use_native_tls()
        .http1_only()
        .redirect(reqwest::redirect::Policy::none())
        .connect_timeout(Duration::from_secs(30))
        .build()
        .map_err(|error| error_chain(&error))
}

/// The message never carries the URL: a presigned one holds its signature,
/// and it only buries the cause in the dialog.
fn send_error(error: reqwest::Error) -> String {
    let connect = error.is_connect();
    let message = error_chain(&error.without_url());
    if connect {
        format!("{CONNECT_FAILED}: {message}")
    } else {
        message
    }
}

/// Starts the PUT with a body fed chunk by chunk. The channel holds one chunk,
/// so a send returns only once reqwest has taken the previous one: memory
/// stays at a couple of chunks whatever the file size, and each acknowledged
/// chunk is honest upload progress for the caller.
fn spawn_put(
    client: reqwest::Client,
    url: reqwest::Url,
    content_type: String,
    size: u64,
) -> Upload {
    let (chunks, receiver) = mpsc::channel::<Bytes>(1);
    let body = reqwest::Body::wrap_stream(futures_util::stream::unfold(
        receiver,
        |mut receiver| async move {
            let chunk = receiver.recv().await?;
            Some((Ok::<_, std::io::Error>(chunk), receiver))
        },
    ));
    let task = async_runtime::spawn(async move {
        // presigned S3 PUTs refuse chunked transfer encoding; an explicit
        // length makes hyper send a plain body and fail if the chunks fall short
        let response = client
            .put(url)
            .header(reqwest::header::CONTENT_TYPE, content_type)
            .header(reqwest::header::CONTENT_LENGTH, size)
            .body(body)
            .send()
            .await
            .map_err(send_error)?;
        let status = response.status();
        if status.is_success() {
            return Ok(());
        }
        let detail = response.text().await.unwrap_or_default();
        let detail = detail.trim();
        Err(if detail.is_empty() {
            format!("blob upload failed: {status}")
        } else {
            format!("blob upload failed: {status} {detail}")
        })
    });
    Upload { chunks, task }
}

/// The request's own error once its task has ended early (the receiver is
/// gone, so a chunk could not be queued).
async fn ended_error(upload: Option<Upload>) -> String {
    let Some(upload) = upload else {
        return "unknown upload".into();
    };
    drop(upload.chunks);
    match tokio::time::timeout(STALL_TIMEOUT, upload.task).await {
        Ok(Ok(Err(error))) => error,
        Ok(Ok(Ok(()))) => "blob upload ended before all bytes were sent".into(),
        Ok(Err(error)) => error.to_string(),
        Err(_) => "blob upload stalled".into(),
    }
}

/// Opens a streaming PUT to a presigned storage URL and returns its id.
///
/// The webview cannot finish this request: its origin is `tauri://localhost`,
/// and the bucket only reflects http(s) origins. Bucket CORS cannot fix it:
/// the rule is already `allowedOrigins: ["*"]`, yet a preflight from
/// `tauri://localhost` gets `access-control-allow-origin: null` (checked
/// 2026-09-29; `https://…` and `http://tauri.localhost` are echoed back).
/// macOS ignores `useHttpsScheme`, so the origin cannot move to http(s).
///
/// The HTTP plugin's client reached the socket and failed before a status
/// came back (`error sending request`), hiding the cause. This uses the
/// system TLS stack and HTTP/1.1; the bytes follow through
/// `put_presigned_chunk` as raw IPC bodies so a file is never held whole in
/// memory nor re-encoded as a JSON array of numbers.
#[tauri::command]
pub fn put_presigned_start(
    uploads: State<'_, Uploads>,
    url: String,
    content_type: String,
    size: u64,
) -> Result<u32, String> {
    let upload = spawn_put(uploads.client()?, storage_url(&url)?, content_type, size);
    Ok(uploads.insert(upload))
}

/// Queues the next slice of the file (raw body, id in `x-upload-id`). Returns
/// once the previous slice has been handed to the connection.
#[tauri::command]
pub async fn put_presigned_chunk(
    uploads: State<'_, Uploads>,
    request: Request<'_>,
) -> Result<(), String> {
    let id: u32 = request
        .headers()
        .get("x-upload-id")
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.parse().ok())
        .ok_or("missing upload id")?;
    let bytes = match request.body() {
        InvokeBody::Raw(bytes) => Bytes::copy_from_slice(bytes),
        InvokeBody::Json(_) => return Err("expected the file bytes".into()),
    };
    let chunks = uploads.sender(id).ok_or("unknown upload")?;
    match tokio::time::timeout(STALL_TIMEOUT, chunks.send(bytes)).await {
        Ok(Ok(())) => Ok(()),
        Ok(Err(_)) => Err(ended_error(uploads.remove(id)).await),
        Err(_) => {
            if let Some(upload) = uploads.remove(id) {
                upload.task.abort();
            }
            Err("blob upload stalled".into())
        }
    }
}

/// Ends the body and waits for storage to answer.
#[tauri::command]
pub async fn put_presigned_finish(uploads: State<'_, Uploads>, id: u32) -> Result<(), String> {
    let upload = uploads.remove(id).ok_or("unknown upload")?;
    drop(upload.chunks);
    match tokio::time::timeout(STALL_TIMEOUT, upload.task).await {
        Ok(Ok(result)) => result,
        Ok(Err(error)) => Err(error.to_string()),
        Err(_) => Err("blob upload stalled".into()),
    }
}

/// Drops an upload the caller gave up on. Unknown ids are fine: a failed
/// chunk or finish has already removed it.
#[tauri::command]
pub fn put_presigned_abort(uploads: State<'_, Uploads>, id: u32) {
    if let Some(upload) = uploads.remove(id) {
        upload.task.abort();
    }
}

/// The most one `get_presigned` call returns. A larger file is read in
/// several calls, so neither side holds more than a slice of it at once.
const GET_SLICE_MAX_BYTES: u64 = 16 * 1024 * 1024;

/// What a ranged answer says the whole object weighs: the number after the
/// slash in `Content-Range: bytes 0-99/1234`.
fn total_of_content_range(value: &str) -> Option<u64> {
    value.rsplit_once('/')?.1.trim().parse().ok()
}

/// `get_presigned`'s answer: a 4-byte big-endian length, that many bytes of
/// JSON (`status`, `content_type`, `total`), then the slice itself.
fn framed(status: u16, content_type: &str, total: Option<u64>, body: &[u8]) -> Vec<u8> {
    let head = serde_json::json!({
        "status": status,
        "content_type": content_type,
        "total": total,
    })
    .to_string();
    let mut out = Vec::with_capacity(4 + head.len() + body.len());
    out.extend_from_slice(&(head.len() as u32).to_be_bytes());
    out.extend_from_slice(head.as_bytes());
    out.extend_from_slice(body);
    out
}

async fn get_slice(
    client: reqwest::Client,
    url: reqwest::Url,
    start: u64,
    length: u64,
) -> Result<Vec<u8>, String> {
    let length = length.clamp(1, GET_SLICE_MAX_BYTES);
    let end = start.saturating_add(length - 1);
    let stalled = || "blob download stalled".to_string();
    let mut response = tokio::time::timeout(
        STALL_TIMEOUT,
        client
            .get(url)
            .header(reqwest::header::RANGE, format!("bytes={start}-{end}"))
            .send(),
    )
    .await
    .map_err(|_| stalled())?
    .map_err(send_error)?;
    let status = response.status();
    let header = |name: reqwest::header::HeaderName| {
        response
            .headers()
            .get(name)
            .and_then(|value| value.to_str().ok())
            .map(str::to_string)
    };
    let content_type = header(reqwest::header::CONTENT_TYPE).unwrap_or_default();
    // an empty object answers 416 with `bytes */0`
    let total = header(reqwest::header::CONTENT_RANGE)
        .as_deref()
        .and_then(total_of_content_range)
        .or_else(|| {
            (status == reqwest::StatusCode::OK)
                .then(|| response.content_length())
                .flatten()
        });
    if !status.is_success() {
        return Ok(framed(status.as_u16(), &content_type, total, &[]));
    }
    let mut body = Vec::new();
    loop {
        let chunk = tokio::time::timeout(STALL_TIMEOUT, response.chunk())
            .await
            .map_err(|_| stalled())?
            .map_err(send_error)?;
        let Some(chunk) = chunk else { break };
        body.extend_from_slice(&chunk);
        // storage that ignored the range would send the whole object
        if body.len() as u64 > length {
            return Err("blob download did not keep to the asked range".into());
        }
    }
    Ok(framed(status.as_u16(), &content_type, total, &body))
}

/// Reads `length` bytes of a presigned storage URL from `start`.
///
/// The webview cannot read them itself for the reason it cannot upload (see
/// `put_presigned_start`): storage answers `tauri://localhost` without an
/// allowed origin, so `fetch` gets the bytes and the webview withholds them.
/// A picture still shows, since `<img>` needs no such permission, but saving
/// a cloud file to a folder, sync, export and the device's preview cache all
/// read through `fetch`.
#[tauri::command]
pub async fn get_presigned(
    uploads: State<'_, Uploads>,
    url: String,
    start: u64,
    length: u64,
) -> Result<tauri::ipc::Response, String> {
    let client = uploads.client()?;
    let url = storage_url(&url)?;
    get_slice(client, url, start, length)
        .await
        .map(tauri::ipc::Response::new)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{Read, Write};
    use std::net::TcpListener;

    const STORAGE_HOST: &str = STORAGE_HOSTS[0];

    /// The host rules alone, as in a build without `PILE_STORAGE_URLS`.
    fn by_host(url: &str) -> Result<reqwest::Url, String> {
        storage_url_with(url, None)
    }

    #[test]
    fn both_b2_regions_are_accepted_during_the_move() {
        assert!(by_host("https://s3.us-east-005.backblazeb2.com/bucket/key?sig=1").is_ok());
        assert!(by_host("https://s3.eu-central-003.backblazeb2.com/bucket/key?sig=1").is_ok());
        assert!(by_host("https://s3.us-west-004.backblazeb2.com/bucket/key").is_err());

        let list = "https://s3.us-east-005.backblazeb2.com/pile-commander/, https://s3.eu-central-003.backblazeb2.com/pile-commander-eu/";
        let pinned = |url: &str| storage_url_with(url, Some(list));
        assert!(pinned("https://s3.us-east-005.backblazeb2.com/pile-commander/a").is_ok());
        assert!(pinned("https://s3.eu-central-003.backblazeb2.com/pile-commander-eu/a").is_ok());
        // each bucket only on its own host
        assert!(pinned("https://s3.eu-central-003.backblazeb2.com/pile-commander/a").is_err());
    }

    #[test]
    fn the_files_worker_is_accepted_whatever_the_pinned_list() {
        let list = "https://s3.eu-central-003.backblazeb2.com/pile-commander-eu/";
        let worker = "https://files.pile-commander.net/uploads/blob/a/b.png?e=1&n=4&s=ab";
        assert!(storage_url_with(worker, Some(list)).is_ok());
        assert!(by_host(worker).is_ok());
        assert!(by_host("http://files.pile-commander.net/uploads/blob/a/b.png").is_err());
        assert!(by_host("https://files.pile-commander.net.example.com/x").is_err());
        assert!(by_host("https://pile-commander.net/x").is_err());
        assert!(by_host("https://files.pile-commander.workers.dev/x").is_err());
    }

    #[test]
    fn only_https_storage_urls_are_accepted() {
        assert!(by_host(&format!("https://{STORAGE_HOST}/bucket/key?sig=1")).is_ok());
        assert!(by_host(&format!("http://{STORAGE_HOST}/bucket/key")).is_err());
        assert!(by_host("https://example.com/bucket/key").is_err());
        assert!(by_host(&format!("https://{STORAGE_HOST}.example.com/key")).is_err());
        assert!(by_host("not a url").is_err());
    }

    #[test]
    fn r2_storage_urls_are_accepted() {
        assert!(by_host("https://abc123.r2.cloudflarestorage.com/bucket/key?sig=1").is_ok());
        assert!(by_host("https://bucket.abc123.r2.cloudflarestorage.com/key?sig=1").is_ok());
        assert!(by_host("https://abc123.eu.r2.cloudflarestorage.com/bucket/key").is_ok());
        assert!(by_host("http://abc123.r2.cloudflarestorage.com/bucket/key").is_err());
        assert!(by_host("https://r2.cloudflarestorage.com/bucket/key").is_err());
        assert!(by_host("https://.r2.cloudflarestorage.com/bucket/key").is_err());
        assert!(by_host("https://evilr2.cloudflarestorage.com/bucket/key").is_err());
        assert!(by_host("https://abc123.r2.cloudflarestorage.com.example.com/key").is_err());
    }

    #[test]
    fn a_listed_bucket_is_the_only_one_accepted() {
        let list = format!("https://{STORAGE_HOST}/pile-files");
        let pinned = |url: &str| storage_url_with(url, Some(&list));

        assert!(pinned(&format!("https://{STORAGE_HOST}/pile-files/uploads/a?sig=1")).is_ok());
        // another customer's bucket on the same host
        assert!(pinned(&format!("https://{STORAGE_HOST}/someone-else/uploads/a?sig=1")).is_err());
        // a bucket whose name only starts the same
        assert!(pinned(&format!("https://{STORAGE_HOST}/pile-files-copy/a")).is_err());
        assert!(pinned(&format!("https://{STORAGE_HOST}/pile-files")).is_err());
        // an R2 address is not on the list, whatever the host rule says
        assert!(pinned("https://abc123.r2.cloudflarestorage.com/pile-files/a").is_err());
    }

    /// What this very build was given (the environment, or apps/client/.env
    /// through build.rs): a value that is set but names no usable prefix
    /// would refuse every upload of the app it is built into
    #[test]
    fn the_storage_this_build_is_pinned_to_is_usable() {
        if STORAGE_URLS.is_some_and(|list| !list.trim().is_empty()) {
            assert!(
                !storage_prefixes(STORAGE_URLS).is_empty(),
                "PILE_STORAGE_URLS is set but holds no https prefix ending with a bucket"
            );
        }
    }

    #[test]
    fn several_storages_can_be_listed_for_a_move() {
        let list = format!(
            "https://{STORAGE_HOST}/pile-files/, https://abc123.r2.cloudflarestorage.com/pile-files/"
        );
        let pinned = |url: &str| storage_url_with(url, Some(&list));
        assert!(pinned(&format!("https://{STORAGE_HOST}/pile-files/a")).is_ok());
        assert!(pinned("https://abc123.r2.cloudflarestorage.com/pile-files/a").is_ok());
        assert!(pinned("https://other.r2.cloudflarestorage.com/pile-files/a").is_err());
    }

    #[test]
    fn an_empty_list_keeps_the_host_rules_and_a_broken_one_refuses() {
        let url = format!("https://{STORAGE_HOST}/any-bucket/a");
        assert!(storage_url_with(&url, Some("")).is_ok());
        assert!(storage_url_with(&url, Some("  ")).is_ok());
        // set, but nothing in it is a usable prefix
        assert!(storage_url_with(&url, Some("not a url")).is_err());
        assert!(storage_url_with(&url, Some(&format!("https://{STORAGE_HOST}"))).is_err());
        assert!(storage_url_with(&url, Some(&format!("http://{STORAGE_HOST}/any-bucket/"))).is_err());
    }

    /// Reads one HTTP/1.1 request with a Content-Length body, answers 200 and
    /// returns the raw head and the body.
    fn serve_one(listener: TcpListener) -> std::thread::JoinHandle<(String, Vec<u8>)> {
        std::thread::spawn(move || {
            let (mut socket, _) = listener.accept().unwrap();
            let mut received = Vec::new();
            let mut buffer = [0u8; 64 * 1024];
            let head_end = loop {
                let read = socket.read(&mut buffer).unwrap();
                received.extend_from_slice(&buffer[..read]);
                if let Some(at) = received.windows(4).position(|w| w == b"\r\n\r\n") {
                    break at + 4;
                }
            };
            let head = String::from_utf8_lossy(&received[..head_end]).to_lowercase();
            let length: usize = head
                .lines()
                .find_map(|line| line.strip_prefix("content-length:"))
                .map(|value| value.trim().parse().unwrap())
                .expect("no content-length");
            while received.len() < head_end + length {
                let read = socket.read(&mut buffer).unwrap();
                received.extend_from_slice(&buffer[..read]);
            }
            socket
                .write_all(b"HTTP/1.1 200 OK\r\ncontent-length: 0\r\n\r\n")
                .unwrap();
            (head, received[head_end..].to_vec())
        })
    }

    #[test]
    fn chunks_arrive_as_one_sized_body() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}/put", listener.local_addr().unwrap());
        let server = serve_one(listener);

        let parts: [&[u8]; 3] = [b"hello ", b"streamed ", b"world"];
        let size: usize = parts.iter().map(|part| part.len()).sum();
        async_runtime::block_on(async {
            let upload = spawn_put(
                build_client().unwrap(),
                reqwest::Url::parse(&url).unwrap(),
                "video/mp4".into(),
                size as u64,
            );
            for part in parts {
                upload.chunks.send(Bytes::from_static(part)).await.unwrap();
            }
            drop(upload.chunks);
            upload.task.await.unwrap().unwrap();
        });

        let (head, body) = server.join().unwrap();
        assert!(head.starts_with("put /put http/1.1"));
        assert!(head.contains("content-type: video/mp4"));
        assert!(!head.contains("transfer-encoding"));
        assert_eq!(body, b"hello streamed world");
    }

    #[test]
    fn a_refused_connection_is_marked_retryable_and_hides_the_url() {
        // bind then drop: nothing listens on the port any more
        let port = TcpListener::bind("127.0.0.1:0")
            .unwrap()
            .local_addr()
            .unwrap()
            .port();
        let url = format!("http://127.0.0.1:{port}/put?X-Amz-Signature=secret");

        let error = async_runtime::block_on(async {
            let upload = spawn_put(
                build_client().unwrap(),
                reqwest::Url::parse(&url).unwrap(),
                "image/png".into(),
                1,
            );
            let _ = upload.chunks.send(Bytes::from_static(b"x")).await;
            drop(upload.chunks);
            upload.task.await.unwrap().unwrap_err()
        });

        assert!(error.starts_with(CONNECT_FAILED), "{error}");
        assert!(!error.contains("secret"), "{error}");
    }

    /// Answers one GET with `answer` and returns the request's head.
    fn answer_one(listener: TcpListener, answer: Vec<u8>) -> std::thread::JoinHandle<String> {
        std::thread::spawn(move || {
            let (mut socket, _) = listener.accept().unwrap();
            let mut received = Vec::new();
            let mut buffer = [0u8; 4096];
            while !received.windows(4).any(|w| w == b"\r\n\r\n") {
                let read = socket.read(&mut buffer).unwrap();
                received.extend_from_slice(&buffer[..read]);
            }
            socket.write_all(&answer).unwrap();
            String::from_utf8_lossy(&received).to_lowercase()
        })
    }

    /// The parts of a `get_presigned` answer: its JSON head and the bytes.
    fn unframed(answer: &[u8]) -> (serde_json::Value, Vec<u8>) {
        let head = u32::from_be_bytes(answer[..4].try_into().unwrap()) as usize;
        (
            serde_json::from_slice(&answer[4..4 + head]).unwrap(),
            answer[4 + head..].to_vec(),
        )
    }

    fn get(url: &str, start: u64, length: u64) -> Result<Vec<u8>, String> {
        async_runtime::block_on(get_slice(
            build_client().unwrap(),
            reqwest::Url::parse(url).unwrap(),
            start,
            length,
        ))
    }

    #[test]
    fn a_slice_comes_with_its_type_and_the_size_of_the_whole() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}/get", listener.local_addr().unwrap());
        let server = answer_one(
            listener,
            b"HTTP/1.1 206 Partial Content\r\ncontent-type: image/webp\r\ncontent-range: bytes 4-8/1234\r\ncontent-length: 5\r\n\r\nslice"
                .to_vec(),
        );

        let (head, body) = unframed(&get(&url, 4, 5).unwrap());

        assert!(server.join().unwrap().contains("range: bytes=4-8"));
        assert_eq!(head["status"], 206);
        assert_eq!(head["content_type"], "image/webp");
        assert_eq!(head["total"], 1234);
        assert_eq!(body, b"slice");
    }

    #[test]
    fn a_refusal_comes_back_as_its_status_without_bytes() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}/get", listener.local_addr().unwrap());
        answer_one(
            listener,
            b"HTTP/1.1 403 Forbidden\r\ncontent-length: 6\r\n\r\ndenied".to_vec(),
        );

        let (head, body) = unframed(&get(&url, 0, 10).unwrap());

        assert_eq!(head["status"], 403);
        assert!(body.is_empty());
    }

    #[test]
    fn storage_that_ignores_the_range_is_not_read_whole() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}/get", listener.local_addr().unwrap());
        answer_one(
            listener,
            b"HTTP/1.1 200 OK\r\ncontent-length: 11\r\n\r\nall of this".to_vec(),
        );

        assert!(get(&url, 0, 4).is_err());
    }

    #[test]
    fn the_whole_size_is_read_from_the_range_header() {
        assert_eq!(total_of_content_range("bytes 0-99/1234"), Some(1234));
        assert_eq!(total_of_content_range("bytes */0"), Some(0));
        assert_eq!(total_of_content_range("bytes 0-99/*"), None);
    }
}
