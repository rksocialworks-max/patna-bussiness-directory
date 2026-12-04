import { Link, useParams } from 'react-router-dom';
import { useFetch } from '@/hooks/useFetch';
import { listDocuments, COLLECTIONS } from '@/services/firebase/firestore';
import PublicHeader from '@/components/PublicHeader';
import { Button } from '@/components/ui/button';
import ApperIcon from '@/components/ApperIcon';
import { absoluteUrl, useSeo } from '@/hooks/useSeo';
import { getStaticContentPage } from '@/content/sitePages';

export const route = { path: '/pages/:slug', layout: 'public', access: 'public' };

export default function PublicContentPage() {
  const { slug } = useParams();
  const { data: page, loading, error, run } = useFetch(async () => {
    try {
      const rows = await listDocuments(COLLECTIONS.contentPagesPublic, {
        filters: [{ field: 'slug_c', value: slug }],
        pageSize: 1,
      });
      const row = rows[0];
      if (row) return { ...row, Id: row.Id ?? row.id };
    } catch {
      // Fall back to bundled content when Firestore content is unavailable.
    }
    return getStaticContentPage(slug);
  }, [slug]);

  const pageUrl = absoluteUrl(`/pages/${slug}`);
  const faqSchema = page?.faqs?.length ? {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: page.faqs.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  } : null;

  useSeo({
    enabled: !loading,
    title: page ? (page.seo_title_c || page.Name) : 'Page not found | Patna Business Directory',
    description: page?.meta_description_c || (page ? `${page.Name} — Patna Business Directory, Bihar.` : 'यह page उपलब्ध नहीं है। Patna Business Directory पर Bihar के local businesses खोजें।'),
    canonical: `/pages/${slug}`,
    noindex: !page,
    jsonLd: page ? [
      {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: page.Name,
        description: page.meta_description_c || '',
        url: pageUrl,
        isPartOf: { '@type': 'WebSite', name: 'Patna Business Directory', url: absoluteUrl('/') },
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: absoluteUrl('/') },
          { '@type': 'ListItem', position: 2, name: page.Name, item: pageUrl },
        ],
      },
      ...(faqSchema ? [faqSchema] : []),
    ] : undefined,
  });

  return (
    <div className="min-h-svh bg-background">
      <PublicHeader />
      <main className="mx-auto max-w-4xl px-4 py-10 md:px-8">
        <Button variant="ghost" size="sm" asChild><Link to="/"><ApperIcon name="ArrowLeft" size={16} /> Back to Home</Link></Button>
        {loading && <div className="mt-6 h-40 animate-pulse rounded-2xl bg-muted" />}
        {error && <p className="mt-6 text-sm text-destructive">{error.message}<Button variant="link" onClick={run}>Retry</Button></p>}
        {!loading && !page && !error && <div className="mt-8 rounded-2xl border border-border p-8 text-center"><h1 className="text-xl font-bold">Page not found</h1></div>}
        {page && <article className="mt-6 rounded-2xl border border-border bg-card p-6 md:p-10"><p className="text-xs font-bold uppercase tracking-widest text-primary">Patna Business Directory</p><h1 className="mt-3 text-3xl font-extrabold">{page.Name}</h1><div className="mt-7 whitespace-pre-line text-sm leading-8 text-muted-foreground">{page.body_c}</div></article>}
      </main>
    </div>
  );
}
