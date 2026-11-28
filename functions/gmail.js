const { GoogleAuth } = require('google-auth-library')
const MailComposer = require('nodemailer/lib/mail-composer')

// The account the function runs as. A Workspace admin gave it domain-wide delegation for the gmail.send scope only
// (admin.google.com > Security > API controls > Domain-wide delegation, client ID of this account), so it can send
// mail as a polisenseai.com user and do nothing else with the mailbox. It signs its own token request through IAM
// Credentials (it has roles/iam.serviceAccountTokenCreator on itself), so no key file and no password exist: a
// change of the user's password does not stop the mail, as it did with the SMTP app password.
const MAILER = 'demo-mailer@landing-page-polisense.iam.gserviceaccount.com'
const SCOPE = 'https://www.googleapis.com/auth/gmail.send'

const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] })

async function json(response, step) {
  const body = await response.json()
  if (!response.ok) throw new Error(`Gmail API, ${step}: ${response.status} ${JSON.stringify(body)}`)
  return body
}

// Sends a nodemailer message (from, to, replyTo, subject, text, html) as `sender`. Returns the Gmail message
// ({ id, threadId, labelIds }).
async function sendWithGmailApi(sender, message) {
  const now = Math.floor(Date.now() / 1000)
  const claims = { iss: MAILER, sub: sender, scope: SCOPE, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 300 }
  const client = await auth.getClient()
  const { data: signed } = await client.request({
    url: `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${MAILER}:signJwt`,
    method: 'POST',
    data: { payload: JSON.stringify(claims) },
  })

  const token = await json(
    await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: signed.signedJwt }),
    }),
    'token',
  )

  const raw = await new MailComposer(message).compile().build()
  return json(
    await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw: raw.toString('base64url') }),
    }),
    'send',
  )
}

module.exports = { MAILER, sendWithGmailApi }
