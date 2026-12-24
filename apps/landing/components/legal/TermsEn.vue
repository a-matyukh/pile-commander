<!-- The body of /terms in English (pages/terms.vue) -->
<script setup lang="ts">
const ai_credits = AI_CREDITS_OPEN
const { operatorName, operatorLocation, governingLaw, abuseEmail } = useSiteLegal()
</script>

<template>
  <p>
    Pile Commander is a file manager and a creative space. The app on your computer works
    without an account, and these terms do not govern what you do there. What
    follows covers the cloud service: folders you keep in the cloud,
    invites, public links, optional listing on the Hub, and the paid plans
    for more room. It is not a general-purpose file host.
  </p>

  <h2>Who we are</h2>
  <p>
    The service is operated by <a href="https://www.kmcn-lab.com/" target="_blank" rel="noopener noreferrer">{{ operatorName }}</a>, established in
    {{ operatorLocation }}. Questions about these terms go to
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a>.
  </p>

  <h2>Accounts</h2>
  <p>
    You sign up with an email address and a password, and confirm the address
    before the account works. We also use it to carry the invites you send and
    to reach you about moderation. You must be at least 13, and old enough to
    agree to the processing of your data where you live — in much of the EU
    that is 16.
  </p>
  <p>
    You are responsible for what you upload and for who you invite. Do not
    share your password. You can delete the account in the app; it asks you to
    sign in again first. We may suspend an account that abuses the service or
    these terms.
  </p>

  <h2>Your content</h2>
  <p>
    What you upload stays yours. To run the service you let us store it, serve
    it to the people you share it with, keep the copies our providers hold in
    backups, and — for public folders only — generate preview images so
    visitors do not have to pull your originals.
  </p>
  <p>
    A public folder is live: anyone with the link sees it as it is now,
    not a frozen copy. While “Allow forks and .pile downloads” is on, visitors
    can copy that folder into their own account or download it as a
    <code>.pile</code>. Taking a folder off the Hub does not make it
    private — that is a separate switch in the app.
  </p>

  <h2>Prohibited content</h2>
  <p>
    You may not publish, share, or list on the Hub anything that is illegal
    where we operate, including (not only): child sexual abuse material;
    content that exploits or endangers minors; terrorist content; malware;
    non-consensual intimate imagery; doxxing; or material that infringes
    someone else’s copyright, trademark, or other rights.
  </p>

  <h2>Abuse of the service</h2>
  <p>
    Spam, phishing, and using the Hub as free file hosting for strangers are
    forbidden. So is working around the limits: bulk-downloading other
    people’s public folders, scripting the app to dodge quotas, rate
    limits, or the fair-use meter on public links, or opening extra accounts
    for the same purpose.
  </p>

  <h2>Limits and fair use</h2>
  <p>
    Free gives one account 100 MB across its cloud folders and trash;
    a single file up to 25 MB; and 3 publications on the Hub. Paid plans give
    more room, larger files, and the Hub without a limit; their numbers are on
    the <NuxtLink to="/pricing">Pricing</NuxtLink> page. Serving a public
    folder to people it is not shared with is metered per month against the
    owner’s allowance, and requests are rate-limited.
  </p>
  <p>
    We may change these numbers as we learn what they should be. We will not
    silently lock or delete what you have already uploaded.
  </p>

  <h2>Paid plans and billing</h2>
  <p>
    Paid plans are subscriptions to more room in the cloud, paid monthly or
    yearly in advance. They differ in how much room they give, not in what the
    app can do. The plans and their prices are on the
    <NuxtLink to="/pricing">Pricing</NuxtLink> page.
  </p>
  <p>
    Payments are handled by Polar (Polar Software, Inc.), our merchant of
    record. Polar sells the subscription to you, charges your payment method,
    adds or includes the sales tax or VAT of your country, and sends the
    receipts; its terms of sale apply to the purchase. To tie a payment to your
    account, we pass Polar your account’s email address and an internal
    account ID.
  </p>
  <p>
    A subscription renews automatically at the end of each period until it is
    canceled. Moving to a bigger plan takes effect at once, and you pay the
    difference for the rest of the current period; moving to a smaller one
    takes effect when the next period starts.
  </p>
  <p>
    If a renewal payment fails, your plan stays while Polar retries it, for up
    to about three weeks, and you can update the payment method in the billing
    portal. If the payment still does not go through, the subscription ends
    and the account moves to Free.
  </p>
  <p>
    If the price of your plan changes, we write to you at least 30 days before
    the new price applies to your subscription, and you can cancel before then.
  </p>

  <h2>Cancellation and refunds</h2>
  <p>
    You can cancel at any time in the billing portal, which the app links to.
    The plan stays until the end of the period you paid for; then the account
    moves to Free.
  </p>
  <p>
    If a paid plan is not for you, write to us within 14 days of your first
    payment and we refund it in full. Later payments and renewals are not
    refunded, except where the law requires it. Deleting your account cancels
    its subscription at once; the unused part of the period is not refunded,
    apart from the 14-day refund of a first payment.
  </p>
  <p>
    When an account moves to a smaller plan or to Free and holds more than the
    new limit, nothing is deleted right away. You can open, download, move,
    and delete your files; you cannot add new ones until you are under the
    limit. If the account is still over its limit 90 days after the change, we
    may delete its cloud folders, starting with those changed longest ago,
    until it fits. We write to you 30 days and 7 days before.
  </p>

  <template v-if="ai_credits">
    <h2>Pile Commander AI and credits</h2>
    <p>
      Pile Commander AI runs the app’s AI actions — summarizing a folder, suggesting names, sorting into folders, ideas — on a model we choose, through our server. It is paid in credits. Using your own provider or your own agent instead costs nothing here.
    </p>
    <p>
      Paid plans include an allowance of credits for each calendar month (UTC); the amounts are on the <NuxtLink to="/pricing">Pricing</NuxtLink> page. The allowance is renewed on the 1st, and what is left of it does not carry over. Credit packs are bought separately, once, through Polar; the starter pack is sold once per account, before any other credits; bought credits do not expire while the account exists. An action uses the plan’s allowance first, then bought credits.
    </p>
    <p>
      How many credits an action takes depends on how much it sends and receives; the app shows the balance and every charge. Credits have no cash value, cannot be transferred, and are lost when the account is deleted.
    </p>
    <p>
      Credit packs are not refunded, except where the law requires it. If a payment for a pack is refunded or reversed, its credits are taken back.
    </p>
    <p>
      AI suggestions can be wrong, and nothing in your folders changes until you confirm it. We may limit automated or excessive use, and change the model behind Pile Commander AI.
    </p>
  </template>

  <h2>Reports, hiding, and takedown</h2>
  <p>
    We do not pre-moderate. Signed-in visitors can report a publication
    from the app; anonymous reports and copyright notices go to the address on
    the <NuxtLink to="/support">Support</NuxtLink> page.
  </p>
  <p>
    Reports from three accounts older than seven days hide a Hub card until a
    moderator looks at it, and the owner is emailed. A folder that people
    have forked takes more reports, and an account’s reports count toward
    hiding three cards a week. Hiding a card does not by
    itself take down the public link: we make a folder private when its
    content is unlawful or a moderator decides it has to go. You can appeal by
    writing to that same address.
  </p>

  <h2>Suspension and termination</h2>
  <p>
    We can hide a publication, make a folder private, or suspend an account
    that breaks these terms. Repeat copyright infringement ends the account.
    You can stop whenever you like: delete a cloud folder, or the whole account,
    in the app.
  </p>

  <h2>Availability and changes</h2>
  <p>
    The cloud service carries no uptime promise and it is not a backup
    service — keep your own copy of anything you cannot lose. The app on your
    computer works offline for exactly that reason. Features and limits may
    change as the service grows.
  </p>
  <p>
    We may change these terms. The date at the top moves, and for anything
    material we write to the address on your account. Using the service after
    that is acceptance.
  </p>

  <h2>No warranty, and what we owe you</h2>
  <p>
    The service is provided as is, without warranties of any kind. To the
    extent the law allows, we are not liable for lost data, lost profits, or
    indirect damages, and our total liability is limited to what you paid us
    for the service in the 12 months before the claim. Nothing here removes
    consumer rights that cannot be waived where you live.
  </p>

  <h2>Governing law and contact</h2>
  <p>
    These terms are governed by the law of {{ governingLaw }}. Questions:
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a>. How we handle your
    data is a separate page: <NuxtLink to="/privacy">Privacy</NuxtLink>.
  </p>
    
</template>
