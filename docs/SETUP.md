# Setting up Wine Cellar

One-off steps for Ben. Claude does the rest (the database, its rules, the
label reader, the code).

## 1. Make room for the database (Supabase allows two free projects)

1. Open https://supabase.com/dashboard and sign in.
2. Click the **Field CRM** project.
3. Click **Project Settings** (the cog, bottom left).
4. Under **General**, scroll to **Pause project** and click **Pause project**.
5. Confirm.

Field CRM's own keep-alive job will then fail and email you twice a week. To
stop the emails: open the CRM repository on GitHub, click **Actions**, click
**Keep Supabase awake**, click **⋯** (top right), then **Disable workflow**.

## 2. Make the repository

1. Open https://github.com/new
2. Repository name: `wine-cellar`
3. Choose **Public**. Leave every other box as it is.
4. Click **Create repository**.

## 3. Let sign-in work without passwords

Once Claude has made the `wine-cellar` Supabase project:

1. In the Supabase dashboard, click the **wine-cellar** project.
2. Click **Authentication** (left), then **Sign In / Providers**.
3. Turn on **Allow anonymous sign-ins**.
4. Click **Save changes**.

## 4. Let it read labels

1. Open https://platform.claude.com, sign in, and click **API keys**.
2. Click **Create key**, name it `wine-cellar`, and copy it.
3. In the Supabase dashboard's **wine-cellar** project, click **Edge Functions** (left), then **Secrets**.
4. In **Name** type `ANTHROPIC_API_KEY`; in **Value** paste the key.
5. Click **Save**.

Reading a label costs about a cent; a thousand bottles, about $10 to $15.

## 5. Publish the app

1. On GitHub, open the `wine-cellar` repository and click **Settings**.
2. Click **Pages** (left).
3. Under **Source**, choose **GitHub Actions**.

After the first merge, the app is at
https://benjaminkeithrose-svg.github.io/wine-cellar/

## 6. Your phone

1. Open the app's address in Safari.
2. Tap **Share**, then **Add to Home Screen**, then **Add**.
3. Open **Cellar** from the Home Screen.
4. Type the code Claude gave you, then tap **Join**.

For your PC, ask Claude for a second code, or make one yourself: ⋯ (top
right), Family, ⋯ beside your name, New code.

## 7. Invite the family

1. In the app, tap **⋯** (top right), then **Family**.
2. Tap **Invite someone**, type their name, then tap **Done**.
3. Tap **Send the message** and pick Messages.

They follow the message: open the link in Safari, add it to the Home Screen,
open it, type the code.

## If the database ever pauses

GitHub emails you when the daily keep-alive fails. Then:

1. Open https://supabase.com/dashboard and click **wine-cellar**.
2. Click **Restore project** and wait a few minutes.

Nothing is lost; phones keep their copy and send their changes when it's back.
