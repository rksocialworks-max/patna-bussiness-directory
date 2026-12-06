import { useEffect, useMemo, useState } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { firebaseApp, isFirebaseConfigured } from '@/lib/firebase';
import ApperIcon from '@/components/ApperIcon';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';

export const route = {
  path: '/admin/facebook-marketing',
  layout: 'owner',
  access: "profile === 'Admin_c'",
};

export const nav = {
  icon: 'Facebook',
  label: 'Facebook AI Marketing',
  section: 'Marketing',
  profiles: ['Admin_c'],
  order: 1,
};

function getCallable(name) {
  if (!isFirebaseConfigured || !firebaseApp) {
    throw new Error('Firebase is not configured.');
  }
  return httpsCallable(getFunctions(firebaseApp, 'asia-south1'), name);
}

function formatDate(value) {
  if (!value) return 'Not scheduled';
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(value));
}

function StatusBadge({ status }) {
  const variant = status === 'Failed'
    ? 'destructive'
    : status === 'Scheduled'
      ? 'secondary'
      : status === 'Published'
        ? 'default'
        : 'outline';
  return <Badge variant={variant}>{status || 'Draft'}</Badge>;
}

export default function AdminFacebookMarketing() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [times, setTimes] = useState('09:00, 13:00, 18:00');
  const [topic, setTopic] = useState('नए स्थानीय व्यवसायों और Patna Business Directory पर फ्री रजिस्ट्रेशन का प्रचार');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');

  const posts = dashboard?.posts ?? [];
  const counts = useMemo(() => ({
    published: posts.filter((post) => post.status === 'Published').length,
    scheduled: posts.filter((post) => post.status === 'Scheduled').length,
    failed: posts.filter((post) => post.status === 'Failed').length,
  }), [posts]);

  async function refresh() {
    setLoading(true);
    setError('');
    try {
      const result = await getCallable('getSocialMarketingDashboard')({});
      setDashboard(result.data);
      setEnabled(result.data.settings.enabled);
      setTimes(result.data.settings.scheduleTimes.join(', '));
    } catch (err) {
      setError(err?.message || 'Marketing dashboard could not be loaded.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function saveSettings(nextEnabled = enabled) {
    setBusy('settings');
    try {
      const scheduleTimes = times.split(',').map((time) => time.trim()).filter(Boolean);
      const result = await getCallable('saveSocialMarketingSettings')({
        enabled: nextEnabled,
        scheduleTimes,
      });
      setEnabled(result.data.enabled);
      toast.success(nextEnabled ? 'Automatic posting enabled.' : 'Automatic posting paused.');
      await refresh();
    } catch (err) {
      toast.error(err?.message || 'Settings could not be saved.');
    } finally {
      setBusy('');
    }
  }

  async function generateDraft() {
    setBusy('generate');
    try {
      const result = await getCallable('generateSocialPostDraft')({ topic });
      setTitle(result.data.title);
      setMessage(result.data.message);
      toast.success('AI draft generated. Review it or schedule it below.');
      await refresh();
    } catch (err) {
      toast.error(err?.message || 'AI could not generate the post.');
    } finally {
      setBusy('');
    }
  }

  async function savePost() {
    setBusy('post');
    try {
      const result = await getCallable('createSocialPost')({
        title,
        message,
        scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
      });
      toast.success(result.data.status === 'Scheduled' ? 'Post scheduled.' : 'Draft saved.');
      setTitle('');
      setMessage('');
      setScheduledAt('');
      await refresh();
    } catch (err) {
      toast.error(err?.message || 'Post could not be saved.');
    } finally {
      setBusy('');
    }
  }

  async function publishNow(postId) {
    setBusy(postId);
    try {
      await getCallable('publishSocialPostNow')({ postId });
      toast.success('Facebook post published.');
      await refresh();
    } catch (err) {
      toast.error(err?.message || 'Facebook publishing failed.');
      await refresh();
    } finally {
      setBusy('');
    }
  }

  const integration = dashboard?.integration ?? {};
  const ready = integration.aiConfigured && integration.facebookConfigured;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Marketing automation</p>
          <h1 className="mt-2 text-3xl font-extrabold">Facebook AI Marketing</h1>
          <p className="mt-2 text-sm text-muted-foreground">Patna Business Directory के लिए AI पोस्ट और ऑटोमैटिक पब्लिशिंग।</p>
        </div>
        <Button variant="outline" onClick={refresh} disabled={loading}>
          <ApperIcon name="RefreshCw" size={16} /> Refresh
        </Button>
      </div>

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          {error}
          <Button variant="link" onClick={refresh}>Retry</Button>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card><CardContent className="flex items-center gap-3 p-5"><ApperIcon name="Send" size={22} className="text-primary" /><div><p className="text-xs text-muted-foreground">Published posts</p><p className="text-2xl font-bold">{loading ? '—' : counts.published}</p></div></CardContent></Card>
        <Card><CardContent className="flex items-center gap-3 p-5"><ApperIcon name="CalendarClock" size={22} className="text-primary" /><div><p className="text-xs text-muted-foreground">Scheduled posts</p><p className="text-2xl font-bold">{loading ? '—' : counts.scheduled}</p></div></CardContent></Card>
        <Card><CardContent className="flex items-center gap-3 p-5"><ApperIcon name="AlertTriangle" size={22} className="text-destructive" /><div><p className="text-xs text-muted-foreground">Failed posts</p><p className="text-2xl font-bold">{loading ? '—' : counts.failed}</p></div></CardContent></Card>
        <Card><CardContent className="flex items-center gap-3 p-5"><ApperIcon name="Bot" size={22} className="text-primary" /><div><p className="text-xs text-muted-foreground">Automation</p><p className="text-lg font-bold">{enabled ? 'Enabled' : 'Paused'}</p></div></CardContent></Card>
      </div>

      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-bold">Connection & automation status</h2>
              <p className="mt-1 text-sm text-muted-foreground">Credentials are stored only in Firebase Secret Manager, never in browser storage.</p>
            </div>
            <Badge variant={ready ? 'success' : 'secondary'}>{ready ? 'Ready to publish' : 'Setup required'}</Badge>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-border p-4">
              <div className="flex items-center gap-2"><ApperIcon name="BrainCircuit" size={18} /><span className="font-semibold">AI content</span></div>
              <p className="mt-2 text-sm text-muted-foreground">{integration.aiConfigured ? 'OpenAI API key configured' : 'OPENAI_API_KEY is not configured'}</p>
            </div>
            <div className="rounded-xl border border-border p-4">
              <div className="flex items-center gap-2"><ApperIcon name="Facebook" size={18} /><span className="font-semibold">Facebook Page</span></div>
              <p className="mt-2 text-sm text-muted-foreground">{integration.facebookConfigured ? 'Page ID and access token configured' : 'META_PAGE_ID / META_PAGE_ACCESS_TOKEN not configured'}</p>
            </div>
          </div>
          {!ready && (
            <div className="rounded-xl border border-warning/30 bg-warning/5 p-4 text-sm">
              <p className="font-semibold">Setup required before automatic publishing</p>
              <p className="mt-1 text-muted-foreground">Firebase Secret Manager में OpenAI API key, Facebook Page ID और Page access token सेट करें। फिर Firebase Functions deploy करें। Page token में pages_manage_posts permission और Page पर CREATE_CONTENT task होना चाहिए।</p>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <div>
              <label htmlFor="post-times" className="mb-2 block text-sm font-semibold">Daily posting times (India time)</label>
              <Input id="post-times" value={times} onChange={(event) => setTimes(event.target.value)} placeholder="09:00, 13:00, 18:00" />
              <p className="mt-1 text-xs text-muted-foreground">एक से चार समय, HH:MM format में, comma से अलग करें।</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => saveSettings(false)} disabled={busy === 'settings'}>Pause automation</Button>
              <Button onClick={() => saveSettings(true)} disabled={busy === 'settings' || !ready}>Enable auto posting</Button>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">Automation बंद होने पर भी पहले से schedule किए गए posts अपने तय समय पर प्रकाशित होंगे।</p>
        </CardContent>
      </Card>

      <div className="grid gap-5 lg:grid-cols-[0.9fr_1.1fr]">
        <Card>
          <CardContent className="space-y-4 p-5">
            <div><h2 className="font-bold">Generate AI post</h2><p className="mt-1 text-sm text-muted-foreground">AI वेबसाइट के approved business और offer records से तथ्य लेकर पोस्ट तैयार करेगा।</p></div>
            <div>
              <label htmlFor="post-topic" className="mb-2 block text-sm font-semibold">Post topic</label>
              <Textarea id="post-topic" value={topic} onChange={(event) => setTopic(event.target.value)} rows={3} />
            </div>
            <Button onClick={generateDraft} disabled={busy === 'generate' || !integration.aiConfigured} className="w-full">
              <ApperIcon name={busy === 'generate' ? 'Loader2' : 'Sparkles'} size={16} /> {busy === 'generate' ? 'Generating…' : 'Generate AI draft'}
            </Button>
            {!integration.aiConfigured && <p className="text-xs text-muted-foreground">पहले OPENAI_API_KEY सेट करें।</p>}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-4 p-5">
            <div><h2 className="font-bold">Create or schedule a post</h2><p className="mt-1 text-sm text-muted-foreground">AI draft को edit करें या अपना caption लिखें।</p></div>
            <div>
              <label htmlFor="post-title" className="mb-2 block text-sm font-semibold">Post title</label>
              <Input id="post-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Post title" />
            </div>
            <div>
              <label htmlFor="post-message" className="mb-2 block text-sm font-semibold">Facebook caption</label>
              <Textarea id="post-message" value={message} onChange={(event) => setMessage(event.target.value)} rows={6} placeholder="अपनी Facebook पोस्ट लिखें..." />
            </div>
            <div>
              <label htmlFor="post-schedule" className="mb-2 block text-sm font-semibold">Schedule time (optional)</label>
              <Input id="post-schedule" type="datetime-local" value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)} />
            </div>
            <Button onClick={savePost} disabled={busy === 'post' || message.trim().length < 20} className="w-full">
              <ApperIcon name="CalendarPlus" size={16} /> {busy === 'post' ? 'Saving…' : scheduledAt ? 'Schedule Facebook post' : 'Save as draft'}
            </Button>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-5">
          <div className="flex items-center justify-between gap-3"><div><h2 className="font-bold">Recent Facebook posts</h2><p className="mt-1 text-sm text-muted-foreground">Drafts, scheduled posts and publishing results.</p></div><Badge variant="outline">{posts.length} posts</Badge></div>
          <div className="mt-5 space-y-3">
            {posts.map((post) => (
              <div key={post.id} className="rounded-xl border border-border p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">{post.title}</p>
                  <StatusBadge status={post.status} />
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{post.message}</p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">{post.status === 'Published' ? 'Published: ' + formatDate(post.publishedAt) : post.status === 'Scheduled' ? 'Scheduled: ' + formatDate(post.scheduledAt) : 'Created: ' + formatDate(post.createdAt)}</span>
                  {['Draft', 'Scheduled', 'Failed'].includes(post.status) && (
                    <Button size="sm" variant="outline" onClick={() => publishNow(post.id)} disabled={!integration.facebookConfigured || busy === post.id}>
                      <ApperIcon name="Send" size={14} /> {busy === post.id ? 'Publishing…' : 'Publish now'}
                    </Button>
                  )}
                </div>
                {post.error && <p className="mt-2 text-xs text-destructive">{post.error}</p>}
              </div>
            ))}
            {!loading && posts.length === 0 && <div className="rounded-xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">अभी कोई पोस्ट नहीं है। पहली AI पोस्ट तैयार करें।</div>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
