import { notFound } from 'next/navigation';
import { getPublicContent } from '../../../../lib/public-content.mjs';
import { hours } from '../../../../components/event-guide';
import ContentUnavailable from '../../../../components/content-unavailable';

export const dynamic='force-dynamic';
export async function generateMetadata() { try{return {title: (await getPublicContent()).volunteers.title + ' · JDE PAC'};}catch{return {title:'Volunteer information · JDE PAC'};} }

export default async function VolunteersPage({params}) {
  let content;try{content=await getPublicContent();}catch{return <ContentUnavailable/>;}
  const {visitor, volunteers: document} = content;
  if ((await params).slug !== visitor.slug) notFound();
  const {event, volunteering, eventLink} = document;
  const date = new Intl.DateTimeFormat('en-CA', {weekday:'long', month:'long', day:'numeric', timeZone:event.timeZone}).format(new Date(event.schedule.start));
  return <>
    <a className="skip" href="#roles">Skip to volunteer roles</a>
    <header id="top" className="volunteer-header">
      <div className="mast wrap"><a className="brand" href="/">JDE PAC</a><nav aria-label="On this page"><a href={eventLink.href}>{eventLink.label}</a></nav></div>
      <div className="wrap volunteer-intro"><p className="eyebrow">{date}</p><h1>{document.title}</h1><p>{event.location}</p><p className="preview">Fictional preview · Signups are not open.</p></div>
    </header>
    <main className="guide wrap">
      <section id="roles" aria-labelledby="roles-title">
        <div className="section-title"><h2 id="roles-title">Ways to help</h2><span>{volunteering.openPlaces} places</span></div>
        {!volunteering.openPlaces&&<p>All volunteer places are filled for now. Thank you for your interest.</p>}
        <ul className="program">{volunteering.opportunities.map(role => <li className="activity" key={role.role+role.schedule.start}>
          <div className="row-head"><h3>{role.role}</h3><span className="time">{hours(role.schedule, event.timeZone)}</span></div>
          <p className="meta">{role.places} {role.places === 1 ? 'place' : 'places'} available</p><p className="detail">{role.description}</p>
        </li>)}</ul>
      </section>
      <aside id="visit" className="visit-section"><h2>How to help</h2><p className="volunteer-instructions">{volunteering.instructions}</p><p className="volunteer-instructions">This is an example page. No volunteer registrations are collected here.</p><a className="directions" href={eventLink.href}>{eventLink.label} →</a></aside>
    </main>
    <footer><div className="wrap"><strong>JDE PAC</strong><a href="/">Community calendar →</a></div></footer>
  </>;
}
