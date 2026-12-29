// The React app. To add a project, edit projects.js instead of this file.
// htm lets React be written like JSX without a build step.
(function () {
  var html = htm.bind(React.createElement);
  var useState = React.useState;
  var GITHUB = 'https://github.com/lekharajfegade01';
  var LINKEDIN = 'https://www.linkedin.com/in/lekharaj-fegade/';

  function unique(lists) {
    return Array.from(new Set(lists.flat()));
  }

  function Hero({ projects }) {
    var shots = projects.filter((p) => p.image).slice(0, 3);
    var stats = [
      [projects.length, 'Projects'],
      [projects.filter((p) => p.live).length, 'Live apps'],
      [unique(projects.map((p) => p.tags || [])).length, 'Technologies'],
    ];
    return html`
      <header className="hero">
        <div className="wrap hero-grid">
          <div>
            <p className="eyebrow">Portfolio</p>
            <h1>Hi, I'm <span className="gradient">Lekharaj Fegade</span></h1>
            <p className="intro">I build web apps that run in the browser, on a computer or a phone.</p>
            <p className="actions">
              <a className="button" href="#projects">See my work</a>
              <a className="button ghost" href=${GITHUB}>GitHub</a>
              <a className="button ghost" href=${LINKEDIN}>LinkedIn</a>
            </p>
            <dl className="stats">
              ${stats.map(([n, label]) => html`<div key=${label}><dt>${label}</dt><dd>${n}</dd></div>`)}
            </dl>
          </div>
          <div className="stack" aria-hidden="true">
            ${shots.map((p, i) => html`<img key=${p.name} className=${'layer layer' + i} src=${p.image} alt="" />`)}
          </div>
        </div>
      </header>`;
  }

  function Card({ project: p }) {
    return html`
      <article className="card" style=${{ '--tint': p.color || '#7c6cf0' }}>
        <a className="shot" href=${p.live || p.code} tabIndex="-1">
          <span className="bar"><i></i><i></i><i></i></span>
          ${p.image
            ? html`<img src=${p.image} alt=${p.name + ' screenshot'} />`
            : html`<span className="letter">${p.name.charAt(0)}</span>`}
        </a>
        <div className="body">
          <p className="cats">${(p.categories || []).join(' · ')}</p>
          <h3>${p.name}</h3>
          <p className="desc">${p.description}</p>
          <ul className="tags">${(p.tags || []).map((t) => html`<li key=${t}>${t}</li>`)}</ul>
          <p className="links">
            ${p.live && html`<a className="button small" href=${p.live}>Live app ↗</a>`}
            ${p.code && html`<a className="button small ghost" href=${p.code}>Code</a>`}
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
          ${inCategory(active).map((p) => html`<${Card} key=${p.name} project=${p} />`)}
        </div>
      </main>`;
  }

  function App() {
    var projects = window.PROJECTS;
    if (!projects) {
      return html`<p className="wrap">The project list could not load. Check projects.js for a missing comma, quote or bracket.</p>`;
    }
    return html`
      <${React.Fragment}>
        <${Hero} projects=${projects} />
        <${Projects} projects=${projects} />
        <footer className="wrap">
          <p>Made by Lekharaj Fegade · <a href=${GITHUB}>GitHub</a> · <a href=${LINKEDIN}>LinkedIn</a></p>
        </footer>
      <//>`;
  }

  ReactDOM.createRoot(document.getElementById('root')).render(html`<${App} />`);
})();
