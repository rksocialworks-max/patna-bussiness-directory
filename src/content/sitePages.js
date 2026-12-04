// Static fallback content for public information pages.
// Firestore `content_pages_public` records take priority when an admin has published a page;
// these entries keep footer links and the sitemap working before that content is filled in.

const UPDATED = '2026-12-05';

const pages = {
  'about-us': {
    Name: 'About Us',
    seo_title_c: 'About Patna Business Directory | Bihar Local Business Listings',
    meta_description_c:
      'Patna Business Directory helps people across Bihar discover trusted local shops, clinics, restaurants, schools and services, and gives small businesses a free place to be found online.',
    body_c: `Patna Business Directory (PatnaBiz) is a local discovery platform for Patna and the rest of Bihar. We bring shops, clinics, restaurants, schools, home services and independent professionals together in one easy-to-search directory.

Our mission is simple: help people in Bihar find trustworthy local businesses quickly, and give small business owners a free place to be discovered online.

What you can do here:
- Search businesses by category, district, city and area.
- Call or WhatsApp a business directly.
- Compare shortlisted businesses and save favourites.
- Discover current local deals and offers.
- Read and share moderated reviews.

Business owners can create a listing, add photos, working hours and contact details, and upgrade to a Premium listing for more visibility.

Every listing is reviewed by our team before it goes live. Information is supplied by business owners, so we recommend confirming prices, timings and availability directly with the business before visiting.

For listing corrections, partnership requests or feedback, use the Contact page on patnabiz.in.`,
  },
  'privacy-policy': {
    Name: 'Privacy Policy',
    seo_title_c: 'Privacy Policy | Patna Business Directory',
    meta_description_c:
      'How Patna Business Directory collects, uses and protects business listing details, enquiry information and basic technical data. Read our privacy policy.',
    body_c: `This Privacy Policy explains what information Patna Business Directory ("we", "us") collects when you use patnabiz.in, and how we use it.

Information we collect
- Business listing details submitted by owners: business name, address, phone, WhatsApp, email, photos and description.
- Information you submit through enquiry, review, report and contact forms, such as your name, mobile number and message.
- Basic technical data such as browser type, device type and pages visited, used to keep the site secure and improve performance.
- Payment reference details when you purchase a Premium plan. We do not store your card, UPI PIN or bank credentials.

How we use information
- To publish and manage business listings.
- To respond to enquiries, support requests and reports.
- To verify reviews and prevent spam or misuse.
- To process Premium plan purchases and send related updates.
- To improve search, navigation and site performance.

Cookies and third parties
We use only essential cookies and local browser storage for features such as saved favourites and theme preference. We use Firebase (Google) for hosting, authentication and database services. Payment processing is handled by the selected payment provider under its own privacy policy.

Data sharing
We do not sell personal data. Information submitted in an enquiry is shared with the relevant business so it can respond. We may disclose information if required by law or to protect the rights and safety of our users.

Data retention and deletion
We keep listing and support records for as long as needed to operate the directory. You can request correction or deletion of your data by contacting us through the Contact page. We will respond within a reasonable time.

Children
The site is not directed at children under 13 and we do not knowingly collect their personal data.

Changes
We may update this policy from time to time. The latest version will always be available on this page.

Contact
For privacy questions or data requests, use the Contact page on patnabiz.in.`,
  },
  'terms-and-conditions': {
    Name: 'Terms & Conditions',
    seo_title_c: 'Terms & Conditions | Patna Business Directory',
    meta_description_c:
      'Terms for using Patna Business Directory, including business listing rules, review moderation, Premium plans, acceptable use and limitation of liability.',
    body_c: `By accessing patnabiz.in you agree to these Terms & Conditions. Please read them carefully.

The directory
Patna Business Directory is a discovery platform that lists businesses in Patna and Bihar. We are not a party to any transaction between a user and a business. All prices, offers, timings and availability are set by the business and may change without notice.

Business listings
- Owners must provide accurate, current and lawful information.
- Listings are reviewed before publication. We may edit, reject or remove a listing that is misleading, incomplete, duplicate or unlawful.
- Owners are responsible for keeping contact details, offers and working hours up to date.
- Premium plans are optional paid services. Payment does not guarantee a specific ranking, lead volume or revenue.

Reviews and user content
- Reviews and reports must be honest and based on real experience.
- We may moderate, edit or remove content that is abusive, false, promotional or unlawful.
- By submitting content you grant us permission to display it on the site and related social channels.

Acceptable use
You must not scrape the site at scale, attempt unauthorised access, upload malicious code, or use the directory to send spam or harass others.

Third-party links
Listings may contain links to business websites, maps or social pages. We are not responsible for their content or practices.

Limitation of liability
The directory is provided on an "as is" basis. To the extent permitted by law, we are not liable for losses arising from reliance on listing information or from dealings with a business.

Governing law
These terms are governed by the laws of India, and disputes are subject to the jurisdiction of courts in Patna, Bihar.

Contact
For questions about these terms, use the Contact page on patnabiz.in.`,
  },
  'refund-cancellation': {
    Name: 'Refund & Cancellation Policy',
    seo_title_c: 'Refund & Cancellation Policy | Patna Business Directory',
    meta_description_c:
      'Refund and cancellation rules for Patna Business Directory Premium plans, including eligibility, how to request a refund and expected processing time.',
    body_c: `This policy applies to paid Premium plans and promotional services purchased on Patna Business Directory.

Premium plan payments
Premium plans are digital services that activate additional visibility for a business listing. Before paying, please review the plan features, duration and price shown on the purchase page.

Cancellation by the business
You may choose not to renew a plan at any time. Cancellation stops future renewals; the current plan remains active until its expiry date.

Refund eligibility
- If a payment was charged but the plan was not activated, contact us with the payment reference and we will verify and correct or refund it.
- If the same payment was charged twice due to a technical error, the duplicate amount will be refunded after verification.
- Refunds are generally not available for a plan that has already been activated and used, except where required by law.
- Requests made after the plan period has ended may not be eligible.

How to request a refund
Use the Contact page and include the business name, payment date, amount and payment reference or UPI transaction ID. We aim to respond within 7 working days.

Processing time
Approved refunds are returned to the original payment method. Bank or UPI processing usually takes 5–10 working days after approval.

Offers and coupons
Offers displayed by businesses are their own responsibility. Refund or service issues related to a business offer must be resolved with that business.

Contact
For payment or refund help, use the Contact page on patnabiz.in.`,
  },
  faq: {
    Name: 'FAQ',
    seo_title_c: 'Frequently Asked Questions | Patna Business Directory',
    meta_description_c:
      'Answers about searching businesses, adding a free listing, Premium plans, reviews, reporting wrong information and contacting Patna Business Directory support.',
    faqs: [
      { q: 'What is Patna Business Directory?', a: 'It is a free directory to discover shops, clinics, restaurants, schools, home services and professionals across Patna and Bihar.' },
      { q: 'How do I find a business?', a: 'Use the search bar on the home page, browse by category or choose your district. You can also filter by city, area and rating.' },
      { q: 'How do I list my business?', a: 'Create an owner account from the Owner Login page, add your business details and submit it for review. Our team verifies new listings before they appear publicly.' },
      { q: 'Is listing free?', a: 'Basic listings are free. Premium plans add extra visibility and features for a fixed period.' },
      { q: 'How do I contact a business?', a: 'Open a business profile and use the Call or WhatsApp button. You can also send an enquiry from the profile page.' },
      { q: 'Are the reviews verified?', a: 'Reviews are moderated before publication. We remove spam and abusive content, but we cannot guarantee every review reflects a completed transaction.' },
      { q: 'How do I report wrong information?', a: 'Open the business profile and use the Report option, or contact us with the correct details.' },
      { q: 'How do I edit or remove my listing?', a: 'Sign in to your owner account and update the listing, or contact support and our team will help.' },
      { q: 'Do you offer refunds?', a: 'Please see the Refund & Cancellation Policy page for details.' },
      { q: 'How do I reach support?', a: 'Use the Contact page on patnabiz.in.' },
    ],
    body_c: `Q. What is Patna Business Directory?
A. It is a free directory to discover shops, clinics, restaurants, schools, home services and professionals across Patna and Bihar.

Q. How do I find a business?
A. Use the search bar on the home page, browse by category or choose your district. You can also filter by city, area and rating.

Q. How do I list my business?
A. Create an owner account from the Owner Login page, add your business details and submit it for review. Our team verifies new listings before they appear publicly.

Q. Is listing free?
A. Basic listings are free. Premium plans add extra visibility and features for a fixed period.

Q. How do I contact a business?
A. Open a business profile and use the Call or WhatsApp button. You can also send an enquiry from the profile page.

Q. Are the reviews verified?
A. Reviews are moderated before publication. We remove spam and abusive content, but we cannot guarantee every review reflects a completed transaction.

Q. How do I report wrong information?
A. Open the business profile and use the Report option, or contact us with the correct details.

Q. How do I edit or remove my listing?
A. Sign in to your owner account and update the listing, or contact support and our team will help.

Q. Do you offer refunds?
A. Please see the Refund & Cancellation Policy page for details.

Q. How do I reach support?
A. Use the Contact page on patnabiz.in.`,
  },
  'help-support': {
    Name: 'Help & Support',
    seo_title_c: 'Help & Support | Patna Business Directory',
    meta_description_c:
      'Get help with your Patna Business Directory listing, account, Premium payment, reviews or data requests. Learn what to include before contacting support.',
    body_c: `Need help with Patna Business Directory? We are here for owners, managers and visitors.

Common requests
- Add, edit or remove a business listing.
- Fix a wrong phone number, address or category.
- Resolve a login or account issue.
- Verify a Premium payment.
- Report a fake listing or abusive review.
- Request correction or deletion of personal data.

Before contacting us
- For listing changes, sign in to your owner account and update the details directly.
- For payment issues, keep the payment reference or UPI transaction ID ready.
- For a wrong listing, include the business name and the correct information.

How to reach us
Use the Contact page and choose the relevant subject. Our team usually responds within 2–3 working days.

Urgent safety issues
If you believe a listing is fraudulent or unsafe, report it from the business profile and mention "urgent" in your message.`,
  },
  disclaimer: {
    Name: 'Disclaimer',
    seo_title_c: 'Disclaimer | Patna Business Directory',
    meta_description_c:
      'Patna Business Directory is an information platform. Listing details, reviews and third-party links are provided for convenience and should be verified directly.',
    body_c: `Patna Business Directory is an information platform. We do not own, operate or endorse the businesses listed on this site.

Listing information such as address, phone number, working hours, prices, offers and services is provided by business owners or collected from public sources. While we review listings before publication, details can change without notice. Please confirm all information directly with the business before visiting or making a payment.

Reviews and ratings reflect the opinions of individual users and are not verified transactions unless stated otherwise.

We are not responsible for any loss, damage or dispute arising from dealings between users and businesses. Any transaction you make with a business is at your own risk.

External links to websites, maps or social pages are provided for convenience. We do not control and are not responsible for third-party content.

If you find incorrect or outdated information, please report it through the Contact page so we can review it.`,
  },
};

export function getStaticContentPage(slug) {
  const page = pages[slug];
  if (!page) return null;
  return {
    Id: `static-${slug}`,
    slug_c: slug,
    status_c: 'Published',
    ModifiedOn: UPDATED,
    ...page,
  };
}
