# Share this order

A campus food-ordering prototype for the Swiggy Food for Thought case study. Aditi shares the paneer biryani she ordered at Deccan Kitchen. Kabir opens the link in his own cart with the portion, extra raita and quantity already selected.

## Try the journey

1. Open Aditi’s **View order**, choose **Share this order**, select **Kabir**, and send the meal in the WhatsApp preview.
2. On Kabir’s phone, tap **Open in Swiggy**. Try **Edit**, change the quantity, or apply **MEAL20**. The default order is ₹205, or ₹185 with the coupon.
3. Tap **Pay** to confirm the demo order. Aditi’s receipt now shows that Kabir ordered through her link. Select **Simulate delivery** on Kabir’s phone to share the version he bought.

**Demo controls** also opens the existing-cart and sold-out-raita scenarios. On a small screen, use the Aditi and Kabir tabs to switch phones. The walkthrough switches to Kabir when the message arrives.

## Run locally

Open `docs/index.html` directly for the two-phone walkthrough. To test links between independent browser profiles with live sender updates, run the included local server from the repository root using Node.js 22 or newer.

```sh
npm start
```

Open `http://127.0.0.1:4173`. The project uses Node’s standard library and has no package dependencies. The local server stores shared receipt activity in memory until it stops. Run `npm test` to check link parsing, bill calculations, conflict handling, delivery snapshots and receipt attribution.

## Deploy on Vercel

1. Unzip the project and put its **contents** in your GitHub repository. `package.json`, `vercel.json`, `api/`, `lib/` and `docs/` should sit together at the repository root.
2. In Vercel, choose **Add New → Project**, import the GitHub repository and select the **Other** framework preset. Use the repository root and leave the build command empty. The included `vercel.json` selects `docs` as the output directory.
3. Deploy and open the resulting project URL. Share that **base URL** with judges to start the two-person walkthrough. **Copy meal link** inside the prototype creates a separate URL that opens directly in the recipient’s cart. [Vercel deployment guide](https://vercel.com/docs/deployments) · [Build settings](https://vercel.com/docs/builds/configure-a-build)

The standard deployment runs the full walkthrough and generates portable meal links. To have a checkout on a **different device** update the sender’s original receipt, connect an Upstash Redis database to the Vercel project, set the two server-side variables below, then redeploy. The app also supports the `KV_REST_API_URL` and `KV_REST_API_TOKEN` variable names provided by some integrations. [Upstash REST API](https://upstash.com/docs/redis/features/restapi)

```text
UPSTASH_REDIS_REST_URL
UPSTASH_REDIS_REST_TOKEN
```

The optional service stores a confirmation for seven days. The sender’s open page checks for updates roughly every ten seconds and when it returns to the foreground. Reopening the base URL in the same sender browser restores the last shared order. In the static version the sender’s receipt updates within the walkthrough and across tabs on the same browser origin.

## GitHub Pages

For static hosting, select **Settings → Pages → Deploy from a branch**, choose your branch and the **/docs** folder, then save. The relative assets and fragment-based meal links work under the repository’s subpath. [GitHub Pages publishing sources](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## What the demo simulates

The people, address labels, restaurant, prices and coupon are sample data. The WhatsApp conversation, UPI payment and delivery are simulated. The copy action creates a working link, and devices with a supported share menu can send it through **More apps**. Hosted links identify the exact restaurant outlet and dish, the chosen portion, add-on and quantity, and a receipt reference. Each recipient gets their own demo address, payment method and coupon eligibility.

At checkout the receiver may tick “Let Aditi see that I ordered this meal.” This is off by default. A private checkout sends no named confirmation.

