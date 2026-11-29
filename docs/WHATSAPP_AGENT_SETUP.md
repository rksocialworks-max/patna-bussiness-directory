# WhatsApp Business Registration Agent — Setup

This integration adds a verified WhatsApp webhook that collects business details conversationally, stores confirmed registrations in `whatsapp_registration_submissions`, and exposes an Admin-only review page at `/admin/whatsapp-registrations`.

## Current workflow
1. A WhatsApp user sends `START` or begins with the business name.
2. The bot collects business name, category, owner name, district, city/area, address, and description.
3. The bot displays a summary. The customer must reply `YES` to submit, `EDIT` to restart, or `CANCEL` to abandon.
4. Confirmed submissions are written by the Firebase Admin SDK to `whatsapp_registration_submissions` with `pending_review` status.
5. Admin reviews the submission in the dashboard. `Approve & Publish` creates an Approved Free business record; the existing public mirror trigger publishes it. Reject marks the submission rejected.

## Configure Meta WhatsApp Cloud API
- Create/configure a Meta app with WhatsApp product and a WhatsApp Business phone number.
- Configure the webhook URL to the deployed `whatsappRegistrationWebhook` function URL.
- Subscribe the webhook to the `messages` field.
- Use a strong random verify token for the webhook verification.
- Store the WhatsApp API credentials in Firebase Functions secrets; do not commit them.

## Firebase secrets
Set these secrets from a trusted terminal using Firebase CLI:
- `WHATSAPP_VERIFY_TOKEN`: random token used only for webhook verification.
- `WHATSAPP_ACCESS_TOKEN`: Meta Cloud API access token.
- `WHATSAPP_PHONE_NUMBER_ID`: Meta phone-number ID.
- `WHATSAPP_APP_SECRET`: Meta app secret, used to verify webhook signatures.
- `GEMINI_API_KEY`: required for the AI answer-extraction step; if the AI request fails, the handler falls back to capturing the user's text as the current field answer.

Example command (the CLI will prompt for the value):
```bash
firebase functions:secrets:set WHATSAPP_VERIFY_TOKEN
firebase functions:secrets:set WHATSAPP_ACCESS_TOKEN
firebase functions:secrets:set WHATSAPP_PHONE_NUMBER_ID
firebase functions:secrets:set WHATSAPP_APP_SECRET
firebase functions:secrets:set GEMINI_API_KEY
```

Deploy Functions and Firestore rules only after credentials are configured and emulator tests pass:
```bash
firebase deploy --only functions,firestore:rules
```

## Admin review
- Open Admin Dashboard → WhatsApp Registrations.
- Only users with the Admin profile can read/update submissions.
- Approving creates a Free listing in the existing `businesses` collection with status `Approved`; it is then published by the existing public-directory sync trigger.
- The WhatsApp-created listing does not yet have a linked Firebase owner account. Ownership claiming/account linking must be a separate verified flow.

## Test before launch
- Webhook GET verification with correct and incorrect tokens.
- Invalid webhook signatures are rejected.
- Non-text messages are ignored safely.
- START, field collection, YES, EDIT, and CANCEL.
- Duplicate webhook message IDs do not create duplicate submissions.
- Submission collection access is Admin-only.
- Admin approval creates one listing and public mirror trigger publishes it.
- Duplicate phone numbers are rejected by the Admin review page.
