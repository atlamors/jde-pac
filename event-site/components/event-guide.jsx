export function hours(schedule, zone) {
  const clock = new Intl.DateTimeFormat('en-US', {
    timeZone: zone, hour: 'numeric', minute: '2-digit', hour12: true,
  });
  const label = value => clock.format(new Date(value)).replace(':00', '').replace(/\s+/g, ' ').toLowerCase();
  const start = label(schedule.start);
  const end = label(schedule.end);
  return (start.slice(-2) === end.slice(-2) ? start.slice(0, -3) : start) + '–' + end;
}

export function EventHeader({ document }) {
  const { event, volunteerLink } = document;
  const date = new Intl.DateTimeFormat('en-CA', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: event.timeZone,
  }).format(new Date(event.schedule.start));
  return <header id="top">
    <div className="mast wrap">
      <a className="brand" href="/" style={{textDecoration:'none'}} aria-label="JDE PAC home"><span aria-hidden="true" className="mark">✳</span> JDE PAC</a>
      <nav aria-label="On this page"><a href="#program">At the market</a><a href="#visit">Plan your visit</a></nav>
    </div>
    <div className="banner">
      <div className="hero wrap">
        <div className="hero-copy">
          <p className="eyebrow date"><span aria-hidden="true">✷</span> {date}{!event.dateConfirmed && ' · Tentative'}</p>
          <h1>{event.title}</h1>
          <p className="welcome">{event.introduction}</p>
          {volunteerLink && <a className="volunteer" href={volunteerLink.href}>{volunteerLink.label} <span aria-hidden="true">↗</span></a>}
        </div>
        <img className="market-art" src="/market-print.svg" alt="" width="440" height="260" />
      </div>
    </div>
    <div className="facts-border"><dl className="facts wrap">
      <div><dt>Market hours</dt><dd>{hours(event.schedule, event.timeZone)}</dd></div>
      <div><dt>Location</dt><dd>{event.location}</dd></div>
      <div><dt>Admission</dt><dd>{event.entry}</dd></div>
    </dl></div>
    {document.sample && <div className="preview wrap"><span aria-hidden="true" /> Fictional event preview</div>}
  </header>;
}

function VendorList({ vendors }) {
  if (!vendors?.length) return null;
  return <ul className="vendors" aria-label="Participating vendors">{vendors.map(v =>
    <li key={v.name}>{v.name}{v.website && <> · <a href={v.website} aria-label={'Visit website for ' + v.name}>Visit website</a></>}</li>
  )}</ul>;
}

function ActivityRow({ activity, zone }) {
  return <li className="activity">
    <div className="row-head"><h3>{activity.title}</h3><span className="time">{hours(activity.schedule, zone)}</span></div>
    <p className="meta"><span>{activity.location}</span><span>{activity.price}</span></p>
    <VendorList vendors={activity.vendors} />
    <p className="detail">{[activity.description, activity.visitorNotes].filter(Boolean).join(' ')}</p>
  </li>;
}

export function ActivityList({ activities, zone }) {
  return <section id="program" aria-labelledby="program-title">
    <div className="section-title"><h2 id="program-title">At the market</h2><span>{activities.length} activities</span></div>
    <ul className="program">{activities.map(a => <ActivityRow key={a.title} activity={a} zone={zone} />)}</ul>
  </section>;
}

export function PlanYourVisit({ visit }) {
  const rows = [
    ['Entrance & access', [visit.arrival, visit.accessibility].filter(Boolean).join(' ')],
    ['Parking', visit.parking], ['What to bring', visit.payments], ['With children', visit.family],
  ];
  return <aside id="visit" aria-labelledby="visit-title">
    <div className="visit-section">
      <h2 id="visit-title">Plan your visit</h2>
      {visit.streetAddress && <address>{visit.streetAddress}</address>}
      {visit.directionsUrl && <a className="directions" href={visit.directionsUrl}>Get directions <span aria-hidden="true">↗</span></a>}
      <dl className="advice">{rows.filter(([,text]) => text).map(([title, text]) => <div key={title}><dt>{title}</dt><dd>{text}</dd></div>)}</dl>
    </div>
  </aside>;
}
