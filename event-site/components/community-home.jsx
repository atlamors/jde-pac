'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

const kinds = ['Event', 'Meeting', 'Lunch', 'Deadline'];
const labels = {Event:'Events',Meeting:'Meetings',Lunch:'Lunches',Deadline:'Deadlines'};
const weekdays = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const dateOf = day => new Date(day + 'T12:00:00Z');
const longDate = day => new Intl.DateTimeFormat('en-CA',{weekday:'long',month:'long',day:'numeric',timeZone:'UTC'}).format(dateOf(day));
const monthName = month => new Intl.DateTimeFormat('en-CA',{month:'long',year:'numeric',timeZone:'UTC'}).format(dateOf(month+'-01'));
function Icon({name}) {
  const paths = {
    previous: 'm14 6-6 6 6 6', next: 'm10 6 6 6-6 6',
    arrow: 'M5 12h14m-6-6 6 6-6 6', external: 'M8 5h11v11M19 5 5 19',
    close: 'm6 6 12 12M6 18 18 6', menu: 'M4 7h16M4 12h16M4 17h16',
  };
  return <svg className="home-icon" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}
const ActionArrow = ({href}) => <Icon name={href.startsWith('/') ? 'arrow' : 'external'} />;
function MenuIcon({open=false}) {
  return <svg className="menu-toggle-icon" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="3" width="20" height="18" rx="4" />
    <path d={open?'M7 8v8':'M9 4v16'} />
  </svg>;
}
function Brand() {
  return <a className="brand" href="/" aria-label="JDE PAC home"><img className="school-mark" src="/jde-school-logo.png" alt="" width="40" height="40" /><span>JDE <span className="brand-pac">PAC</span></span></a>;
}
function LunchLink({href}) {
  return <a className="lunch-shortcut" href={href}>Order lunch <Icon name="external" /></a>;
}
function NavigationLinks({data,onCalendar,onNavigate}) {
  return <>
    <a href="/" aria-current="page" onClick={onNavigate}>Home</a>
    <button type="button" onClick={()=>onCalendar('Event')}>Events</button>
    <a href={data.eventPath+'/volunteers'} onClick={onNavigate}>Volunteer</a>
    <button type="button" onClick={()=>onCalendar('Meeting')}>Meetings</button>
    <a href="https://www.sd35.bc.ca/jde/pac" onClick={onNavigate}>About the PAC <Icon name="external" /></a>
  </>;
}
function MobileNavigation({data,onCalendar,close}) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    const trigger = document.activeElement;
    const desktop = window.matchMedia('(min-width: 851px)');
    const previousOverflow = document.body.style.overflow;
    const closeForDesktop = () => { if (desktop.matches) close(); };
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    desktop.addEventListener('change',closeForDesktop);
    closeForDesktop();
    return () => {
      desktop.removeEventListener('change',closeForDesktop);
      document.body.style.overflow = previousOverflow;
      dialog.close();
      if (desktop.matches) document.querySelector('.home-header .brand')?.focus();
      else trigger?.focus();
    };
  },[close]);
  return <dialog ref={ref} id="mobile-navigation" className="mobile-menu" aria-label="Navigation menu" onCancel={close}>
    <div className="mobile-menu-header home-shell">
      <Brand />
      <LunchLink href={data.lunchUrl} />
      <button type="button" className="menu-button" aria-label="Close navigation menu" onClick={close} autoFocus><MenuIcon open /></button>
    </div>
    <nav className="mobile-menu-links home-shell" aria-label="Mobile navigation">
      <NavigationLinks data={data} onCalendar={onCalendar} onNavigate={close} />
    </nav>
  </dialog>;
}
function timeLabel(item, zone) {
  if (item.allDay) return 'All day';
  const format = value => new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',hour12:true,timeZone:zone}).format(new Date(value)).replace(':00','').replace(/\s+/g,' ').toLowerCase();
  const start = format(item.start);
  if (!item.end) return item.kind === 'Deadline' ? 'By ' + start : start;
  const end = format(item.end);
  return (start.slice(-2) === end.slice(-2) ? start.slice(0,-3) : start) + '–' + end;
}
function shiftMonth(month, delta) {
  const [year,number] = month.split('-').map(Number);
  return new Date(Date.UTC(year,number-1+delta,1)).toISOString().slice(0,7);
}
function monthCells(month) {
  const [year,number] = month.split('-').map(Number);
  const first = new Date(Date.UTC(year,number-1,1));
  const days = new Date(Date.UTC(year,number,0)).getUTCDate();
  const count = Math.ceil((first.getUTCDay()+days)/7)*7;
  return Array.from({length:count},(_,i) => {
    const date = new Date(Date.UTC(year,number-1,i-first.getUTCDay()+1));
    return {day:date.toISOString().slice(0,10),number:date.getUTCDate(),outside:date.getUTCMonth()!==number-1};
  });
}

function ItemDetails({item,zone,close}) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    const trigger = document.activeElement;
    dialog.showModal();
    return () => { dialog.close(); trigger?.focus(); };
  },[]);
  return <dialog ref={ref} className="date-dialog" aria-labelledby="detail-title" onCancel={close} onClose={close} onClick={event => {if (event.target === event.currentTarget) close();}}>
    <div className="dialog-content">
      <div className="dialog-top"><span className={'category '+item.kind.toLowerCase()}>{item.kind}</span><button type="button" className="icon-button close-dialog" onClick={close} aria-label="Close details"><Icon name="close" /></button></div>
      <h2 id="detail-title">{item.title}</h2>
      <p className="detail-date">{longDate(item.day)}<br />{timeLabel(item,zone)}</p>
      {item.location && <p className="detail-location">{item.location}</p>}
      <p className="dialog-summary">{item.summary}</p>
      {item.agenda?.length > 0 && <div className="meeting-agenda"><h3>On the agenda</h3><ul>{item.agenda.map(line=><li key={line}>{line}</li>)}</ul></div>}
      {item.details && <p className="dialog-note">{item.details}</p>}
      {item.action && <a className="solid-link" href={item.action.href}>{item.action.label}<ActionArrow href={item.action.href} /></a>}
      <p className="dialog-sample">Fictional example · Details are for preview only.</p>
    </div>
  </dialog>;
}

export default function CommunityHome({data}) {
  const [month,setMonth] = useState(data.defaultMonth);
  const [filter,setFilter] = useState('All');
  const [selected,setSelected] = useState(null);
  const [menuOpen,setMenuOpen] = useState(false);
  const closeMenu = useCallback(()=>setMenuOpen(false),[]);
  const items = data.calendar.filter(item => item.day.startsWith(month) && (filter==='All' || item.kind===filter));
  const jumpToCalendar = kind => {
    setFilter(kind);
    const next = data.calendar.find(item => kind==='All' || item.kind===kind);
    if (next) setMonth(next.day.slice(0,7));
    setMenuOpen(false);
    document.getElementById('calendar').scrollIntoView({block:'start'});
  };
  const byDay = Object.groupBy(items,item=>item.day);
  return <div className="community-home" id="top">
    <a className="skip" href="#calendar">Skip to calendar</a>
    <header className="home-header">
      <div className="home-shell home-mast">
        <Brand />
        <nav id="home-navigation" aria-label="Main navigation">
          <NavigationLinks data={data} onCalendar={jumpToCalendar} />
        </nav>
        <LunchLink href={data.lunchUrl} />
        <button type="button" className="menu-button" aria-expanded={menuOpen} aria-controls="mobile-navigation" aria-haspopup="dialog" aria-label="Open navigation menu" onClick={()=>setMenuOpen(true)}><MenuIcon /></button>
      </div>
    </header>
    <main className="home-shell">
      <section className="home-calendar" id="calendar" aria-labelledby="calendar-title">
        <div className="calendar-intro">
          <div><p className="home-eyebrow">Josette Dandurand Elementary</p><h1 id="calendar-title">Community calendar</h1></div>
          <p className="sample-label">Fictional preview</p>
        </div>
        <div className="calendar-toolbar">
          <div className="month-heading"><h2 aria-live="polite">{monthName(month)}</h2><div className="month-controls">
            <button className="icon-button" onClick={()=>setMonth(shiftMonth(month,-1))} aria-label="Previous month"><Icon name="previous" /></button>
            <button className="icon-button" onClick={()=>setMonth(shiftMonth(month,1))} aria-label="Next month"><Icon name="next" /></button>
          </div></div>
          <div className="calendar-filters" role="group" aria-label="Filter calendar">
            {['All',...kinds].map(kind=><button key={kind} className={filter===kind?'is-selected':''} aria-pressed={filter===kind} onClick={()=>setFilter(kind)}>{labels[kind] || kind}</button>)}
          </div>
        </div>
        {items.length===0 && <div className="calendar-empty" role="status"><p>No {filter==='All'?'dates':labels[filter].toLowerCase()} listed for {monthName(month)}.</p><button onClick={()=>{setMonth(data.defaultMonth);setFilter('All');}}>See the example dates</button></div>}
        <div className="month-view" aria-label={monthName(month)+' calendar'}>
          <div className="weekday-row" aria-hidden="true">{weekdays.map(day=><span key={day}>{day}</span>)}</div>
          <div className="month-grid">
            {monthCells(month).map(cell=><div className={'calendar-day'+(cell.outside?' outside':'')} key={cell.day}>
              <span className="day-number" aria-hidden="true">{cell.number}</span>
              {!cell.outside && (byDay[cell.day] || []).map(item=><button key={item.id} className={'calendar-item '+item.kind.toLowerCase()} onClick={()=>setSelected(item)} aria-label={item.title+', '+longDate(item.day)+', '+timeLabel(item,data.timeZone)}>
                <strong>{item.title}</strong><span className="item-time">{timeLabel(item,data.timeZone)}</span>
              </button>)}
            </div>)}
          </div>
        </div>
        <div className="agenda-view" aria-label={monthName(month)+' agenda'}>
          {items.map(item=><button className="agenda-item" key={item.id} onClick={()=>setSelected(item)} aria-label={item.title+', '+longDate(item.day)+', '+timeLabel(item,data.timeZone)}>
            <span className="agenda-date"><strong>{Number(item.day.slice(-2))}</strong><span>{weekdays[dateOf(item.day).getUTCDay()]}</span></span>
            <span className="agenda-copy"><strong>{item.title}</strong><span className="agenda-meta">{item.kind}<span aria-hidden="true">·</span>{timeLabel(item,data.timeZone)}</span></span><span className="agenda-arrow"><Icon name="next" /></span>
          </button>)}
        </div>
        <p className="calendar-hint">Select an item for details.</p>
      </section>
      <section className="home-news" aria-labelledby="news-title">
        <div className="news-heading"><h2 id="news-title">News & coming up</h2><span>From your PAC</span></div>
        <div className="news-grid">{data.news.map(item=><article className="news-story" key={item.id}>
          <time className="story-date" dateTime={item.day}>{new Intl.DateTimeFormat('en-CA',{month:'short',day:'numeric',timeZone:'UTC'}).format(dateOf(item.day))}</time><h3>{item.title}</h3><p className="story-summary">{item.summary}</p>{item.action && <a className="story-link" href={item.action.href}>{item.action.label}<ActionArrow href={item.action.href} /></a>}
        </article>)}</div>
      </section>
    </main>
    <footer className="home-footer"><div className="home-shell"><div><strong>JDE PAC</strong><span>Our school. Our community.</span></div><a href="https://www.sd35.bc.ca/jde/pac">Contact the PAC <Icon name="external" /></a></div></footer>
    {menuOpen && <MobileNavigation data={data} onCalendar={jumpToCalendar} close={closeMenu} />}
    {selected && <ItemDetails key={selected.id} item={selected} zone={data.timeZone} close={()=>setSelected(null)} />}
  </div>;
}
