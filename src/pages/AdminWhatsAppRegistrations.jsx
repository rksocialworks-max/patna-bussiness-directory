import { useFetch } from '@/hooks/useFetch';
import { listDocuments, createDocument, updateDocument, COLLECTIONS } from '@/services/firebase/firestore';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import ApperIcon from '@/components/ApperIcon';
import { notifyWhatsAppRegistrationReview } from '@/services/firebase/functions';

export const route = { path: '/admin/whatsapp-registrations', layout: 'owner', access: "profile === 'Admin_c'" };
export const nav = { icon: 'MessageCircle', label: 'WhatsApp Registrations', section: 'Administration', profiles: ['Admin_c'], order: 4 };

const cleanPhone = (value) => String(value || '').replace(/\D/g, '');

export default function AdminWhatsAppRegistrations() {
  const { data, loading, error, run } = useFetch(async () => {
    const rows = await listDocuments(COLLECTIONS.whatsappSubmissions, { sort: 'createdAt', direction: 'desc', pageSize: 100 });
    return rows;
  }, []);
  const submissions = data || [];

  async function approve(record) {
    const confirmed = window.confirm('इस WhatsApp registration को Business Listings में Approved रूप में जोड़ें?');
    if (!confirmed) return;
    try {
      const phone = cleanPhone(record.phone);
      const duplicates = await listDocuments(COLLECTIONS.businesses, { filters: [{ field: 'phone_c', value: phone }], pageSize: 100 });
      if (duplicates.length) {
        toast.error('इस मोबाइल नंबर से बिजनेस पहले से मौजूद है। पहले Business Listings में जाँच करें।');
        return;
      }
      const business = await createDocument(COLLECTIONS.businesses, {
        Name: record.businessName,
        category_c: record.category,
        subcategory_c: '',
        business_type_c: 'Physical Store / Shop',
        owner_name_c: record.ownerName,
        phone_c: phone,
        whatsapp_c: cleanPhone(record.whatsapp || record.phone),
        district_c: record.district,
        city_c: record.city,
        area_c: record.area || '',
        pincode_c: record.pincode || '',
        address_c: record.address,
        description_c: record.description,
        ownerUid: null,
        ownerEmail: null,
        status_c: 'Approved',
        listing_type_c: 'Free',
        is_premium_c: false,
        is_verified_c: false,
        rating_c: 0,
        reviews_count_c: 0,
        featured_order_c: 99,
      });
      await updateDocument(COLLECTIONS.whatsappSubmissions, record.id, { status: 'approved', businessId: business.id, reviewedAt: new Date().toISOString() }, { skipRead: true });
      let notice = 'Listing Approved और Business Directory में जोड़ दी गई।';
      try { await notifyWhatsAppRegistrationReview({ phone, decision: 'approved', businessName: record.businessName }); }
      catch { notice += ' WhatsApp confirmation नहीं भेजा जा सका।'; }
      toast.success(notice);
      await run();
    } catch (e) {
      toast.error(e?.message || 'Registration approve नहीं हो सका।');
    }
  }

  async function reject(record) {
    const reason = window.prompt('Reject करने का कारण (वैकल्पिक):');
    if (reason === null) return;
    try {
      await updateDocument(COLLECTIONS.whatsappSubmissions, record.id, { status: 'rejected', rejectionReason: reason.trim(), reviewedAt: new Date().toISOString() }, { skipRead: true });
      let notice = 'WhatsApp registration rejected.';
      try { await notifyWhatsAppRegistrationReview({ phone: record.phone, decision: 'rejected', businessName: record.businessName }); }
      catch { notice += ' ग्राहक को WhatsApp सूचना नहीं भेजी जा सकी।'; }
      toast.success(notice);
      await run();
    } catch (e) {
      toast.error(e?.message || 'Registration reject नहीं हो सका।');
    }
  }

  const pending = submissions.filter((s) => !['approved', 'rejected'].includes(s.status));
  const approved = submissions.filter((s) => s.status === 'approved');
  const rejected = submissions.filter((s) => s.status === 'rejected');

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">WhatsApp Registration</p>
        <h1 className="mt-2 text-3xl font-extrabold">WhatsApp Business Submissions</h1>
        <p className="mt-2 text-sm text-muted-foreground">WhatsApp Agent से आए बिजनेस रजिस्ट्रेशन की जाँच करें और उन्हें Directory में प्रकाशित करें।</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">Pending Review</p><p className="text-2xl font-extrabold">{pending.length}</p></div>
        <div className="rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">Approved</p><p className="text-2xl font-extrabold">{approved.length}</p></div>
        <div className="rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">Rejected</p><p className="text-2xl font-extrabold">{rejected.length}</p></div>
      </div>
      <div className="flex justify-end"><Button variant="outline" onClick={run} disabled={loading}><ApperIcon name="RefreshCw" size={15}/> Refresh</Button></div>
      {error && <div className="rounded-xl border border-destructive/30 p-4 text-sm text-destructive">{error.message || 'Submissions load नहीं हो सके।'}</div>}
      {loading && <div className="rounded-xl border p-5 text-sm text-muted-foreground">WhatsApp registrations लोड हो रहे हैं…</div>}
      {!loading && submissions.length === 0 && <div className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">अभी WhatsApp से कोई registration प्राप्त नहीं हुआ है।</div>}
      {!loading && submissions.map((item) => (
        <article key={item.id} className="rounded-2xl border bg-card p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-bold">{item.businessName || 'Unnamed Business'}</h2><Badge variant={item.status === 'approved' ? 'secondary' : item.status === 'rejected' ? 'destructive' : 'outline'}>{item.status || 'pending_review'}</Badge></div>
          <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
            <p><span className="text-muted-foreground">Category:</span> {item.category || '—'}</p>
            <p><span className="text-muted-foreground">Owner:</span> {item.ownerName || '—'}</p>
            <p><span className="text-muted-foreground">Phone:</span> {item.phone || '—'}</p>
            <p><span className="text-muted-foreground">District:</span> {item.district || '—'}</p>
            <p><span className="text-muted-foreground">City/Area:</span> {item.city || '—'}</p>
            <p><span className="text-muted-foreground">Address:</span> {item.address || '—'}</p>
          </div>
          {item.description && <p className="mt-3 rounded-lg bg-muted/50 p-3 text-sm">{item.description}</p>}
          {item.status !== 'approved' && item.status !== 'rejected' && <div className="mt-4 flex flex-wrap justify-end gap-2"><Button variant="outline" onClick={() => reject(item)}>Reject</Button><Button onClick={() => approve(item)}><ApperIcon name="CheckCircle" size={15}/> Approve & Publish</Button></div>}
          {item.status === 'approved' && <p className="mt-3 text-sm text-success">Approved Business ID: {item.businessId || '—'}</p>}
          {item.status === 'rejected' && item.rejectionReason && <p className="mt-3 text-sm text-muted-foreground">Reason: {item.rejectionReason}</p>}
        </article>
      ))}
    </div>
  );
}
