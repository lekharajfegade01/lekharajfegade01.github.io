// The React app. To add a project, edit projects.js instead of this file.
// htm lets React be written like JSX without a build step.
(function () {
  var html = htm.bind(React.createElement);
  var useState = React.useState;
  var useEffect = React.useEffect;
  var useRef = React.useRef;
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Only web addresses, files of this site and an uploaded photo are used as links or pictures.
  function safe(url) {
    return url && (/^https?:\/\//i.test(url) || /^data:image\/jpeg;base64,/.test(url) || /^[\w./-]+$/.test(url)) ? url : '';
  }

  function unique(lists) {
    return Array.from(new Set(lists.flat()));
  }

  // Becomes true the first time the element is scrolled into view.
  function useReveal() {
    var ref = useRef(null);
    var [shown, setShown] = useState(calm || !window.IntersectionObserver);
    useEffect(() => {
      if (shown) return;
      var observer = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) setShown(true);
      }, { threshold: 0.12 });
      observer.observe(ref.current);
      return () => observer.disconnect();
    }, [shown]);
    return [ref, shown];
  }

  // Counts from 0 up to the number.
  function Count({ to }) {
    var [n, setN] = useState(calm ? to : 0);
    useEffect(() => {
      if (calm) return;
      var start = Date.now();
      var timer = setInterval(() => {
        var done = Math.min((Date.now() - start) / 1200, 1);
        setN(Math.round(to * done));
        if (done === 1) clearInterval(timer);
      }, 40);
      return () => clearInterval(timer);
    }, [to]);
    return n;
  }

  // Leans a card towards the mouse.
  function tilt(event) {
    if (calm || event.pointerType !== 'mouse') return;
    var card = event.currentTarget;
    var box = card.getBoundingClientRect();
    card.style.setProperty('--ry', ((event.clientX - box.left) / box.width - 0.5) * 8 + 'deg');
    card.style.setProperty('--rx', (0.5 - (event.clientY - box.top) / box.height) * 8 + 'deg');
    card.style.setProperty('--x', event.clientX - box.left + 'px');
    card.style.setProperty('--y', event.clientY - box.top + 'px');
  }

  function untilt(event) {
    event.currentTarget.style.removeProperty('--rx');
    event.currentTarget.style.removeProperty('--ry');
  }

  // Scrolls without changing the address, which on /admin would leave the page.
  function toProjects(event) {
    event.preventDefault();
    document.getElementById('projects').scrollIntoView();
  }

  function Hero({ projects, profile }) {
    var shots = profile.showPictures ? projects.filter((p) => safe(p.image)).slice(0, 3) : [];
    var stats = [
      [projects.length, 'Projects'],
      [projects.filter((p) => p.live).length, 'Live apps'],
      [unique(projects.map((p) => p.tags || [])).length, 'Technologies'],
    ];
    return html`
      <header className="hero">
        <div className="wrap hero-grid">
          <div className="intro-block">
            <div className="who">
              ${profile.showPhoto && safe(profile.photo) && html`<img className="avatar" src=${profile.photo} alt=${profile.name} width="72" height="72" />`}
              <p className="eyebrow">Portfolio</p>
            </div>
            <h1>Hi, I'm <span className="gradient">${profile.name}</span></h1>
            <p className="intro">${profile.intro}</p>
            <p className="actions">
              <a className="button" href="#projects" onClick=${toProjects}>See my work</a>
              ${profile.showGithub && safe(profile.github) && html`<a className="button ghost" href=${profile.github}>GitHub</a>`}
              ${profile.showLinkedin && safe(profile.linkedin) && html`<a className="button ghost" href=${profile.linkedin}>LinkedIn</a>`}
            </p>
            ${profile.showStats && html`<dl className="stats">
              ${stats.map(([n, label]) => html`<div key=${label}><dt>${label}</dt><dd><${Count} to=${n} /></dd></div>`)}
            </dl>`}
          </div>
          <div className="stack" aria-hidden="true">
            ${shots.map((p, i) => html`<img key=${p.name} className=${'layer layer' + i} src=${p.image} alt="" />`)}
          </div>
        </div>
      </header>`;
  }

  function Card({ project: p, index }) {
    var [ref, shown] = useReveal();
    return html`
      <article ref=${ref} className=${'card' + (shown ? ' shown' : '')} onPointerMove=${tilt} onPointerLeave=${untilt}
        style=${{ '--tint': p.color || '#7c6cf0', '--delay': (index % 3) * 120 + 'ms' }}>
        <a className="shot" href=${safe(p.live) || safe(p.code) || undefined} tabIndex="-1">
          <span className="bar"><i></i><i></i><i></i></span>
          ${safe(p.image)
            ? html`<img src=${p.image} alt=${p.name + ' screenshot'} />`
            : html`<span className="letter">${p.name.charAt(0)}</span>`}
        </a>
        <div className="body">
          <p className="cats">${(p.categories || []).join(' · ')}</p>
          <h3>${p.name}</h3>
          <p className="desc">${p.description}</p>
          <ul className="tags">${(p.tags || []).map((t) => html`<li key=${t}>${t}</li>`)}</ul>
          <p className="links">
            ${safe(p.live) && html`<a className="button small" href=${p.live}>Live app ↗</a>`}
            ${safe(p.code) && html`<a className="button small ghost" href=${p.code}>Code</a>`}
          </p>
        </div>
      </article>`;
  }

  function Projects({ projects }) {
    var [active, setActive] = useState('All');
    var names = ['All', ...unique(projects.map((p) => p.categories || []))];
    var inCategory = (name) => projects.filter((p) => name === 'All' || (p.categories || []).includes(name));
    return html`
      <main className="wrap" id="projects">
        <h2>My projects</h2>
        <div className="filters" role="group" aria-label="Filter projects by category">
          ${names.map((name) => html`
            <button key=${name} type="button" className="filter" aria-pressed=${name === active} onClick=${() => setActive(name)}>
              ${name} <span>${inCategory(name).length}</span>
            </button>`)}
        </div>
        <div className="grid">
          ${inCategory(active).map((p, i) => html`<${Card} key=${active + p.name} project=${p} index=${i} />`)}
        </div>
      </main>`;
  }

  function App() {
    var [data, setData] = useState(null);
    var [draft, setDraft] = useState(null);
    useEffect(() => {
      window.Portfolio.load().then(setData);
    }, []);
    if (!data) return html`<p className="wrap loading">Loading…</p>`;
    if (!data.projects) {
      return html`<p className="wrap">The project list could not load. Check projects.js for a missing comma, quote or bracket.</p>`;
    }
    var editing = !!window.ADMIN_PAGE;
    var shown = draft || data;
    var projects = shown.projects.filter((p) => !p.hidden);
    var profile = shown.profile;
    // The editor stays in place while previewing, so nothing typed is lost.
    return html`
      <${React.Fragment}>
        ${editing && html`<div hidden=${!!draft}><${window.PortfolioAdmin} data=${data} preview=${(d) => { setDraft(d); window.scrollTo(0, 0); }} /></div>`}
        ${draft && editing && html`<div className="savebar previewing"><strong>Preview</strong>
          <button type="button" className="filter" onClick=${() => setDraft(null)}>Back to editing</button></div>`}
        ${(!editing || draft) && html`
          <${React.Fragment}>
            <${Hero} projects=${projects} profile=${profile} />
            <${Projects} projects=${projects} />
            <footer className="wrap">
              <p>Made by ${profile.name}
                ${profile.showGithub && safe(profile.github) && html` · <a href=${profile.github}>GitHub</a>`}
                ${profile.showLinkedin && safe(profile.linkedin) && html` · <a href=${profile.linkedin}>LinkedIn</a>`}</p>
            </footer>
          <//>`}
      <//>`;
  }

  ReactDOM.createRoot(document.getElementById('root')).render(html`<${App} />`);
})();
