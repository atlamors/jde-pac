import { notFound } from 'next/navigation';
import { getPublicContent } from '../../../lib/public-content.mjs';
import { EventHeader, ActivityList, PlanYourVisit } from '../../../components/event-guide';
import ContentUnavailable from '../../../components/content-unavailable';

export const dynamic='force-dynamic';

export async function generateMetadata() {
  try{return { title: (await getPublicContent()).visitor.event.title + ' · JDE PAC' };}catch{return {title:'Event information · JDE PAC'};}
}

export default async function EventPage({ params }) {
  const { slug } = await params;
  let content;try{content=await getPublicContent();}catch{return <ContentUnavailable/>;}
  const document = content.visitor;
  if (slug !== document.slug || document.audience !== 'visitors') notFound();
  return <>
    <a className="skip" href="#program">Skip to activities</a>
    <main>
      <EventHeader document={document} />
      <div className="guide wrap">
        <ActivityList activities={document.event.activities} zone={document.event.timeZone} />
        <PlanYourVisit visit={document.event.visit} />
      </div>
    </main>
    <footer><div className="wrap"><strong>JDE PAC</strong><a href="#top">Back to top ↑</a></div></footer>
  </>;
}
