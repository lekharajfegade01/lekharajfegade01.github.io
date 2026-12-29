// The editor shown at /admin. Firebase's rules, not this file, decide who can save.
(function () {
  var html = htm.bind(React.createElement);
  var useState = React.useState;
  var useEffect = React.useEffect;
  var SDK = 'https://www.gstatic.com/firebasejs/13.5.1/firebase-';

  async function connect() {
    var [app, auth, store] = await Promise.all([import(SDK + 'app.js'), import(SDK + 'auth.js'), import(SDK + 'firestore.js')]);
    var instance = app.initializeApp(window.FIREBASE_CONFIG);
    return { auth: auth, store: store, session: auth.getAuth(instance), db: store.getFirestore(instance) };
  }

  var nextId = 0;
  function withIds(data) {
    return { profile: data.profile, projects: data.projects.map((p) => Object.assign({}, p, { id: p.id || 'p' + Date.now() + '-' + nextId++ })) };
  }

  function list(text) {
    return text.split(',').map((s) => s.trim()).filter(Boolean);
  }

  function Field({ label, value, onChange, area }) {
    return html`<label className="field"><span>${label}</span>
      ${area
        ? html`<textarea rows="3" value=${value || ''} onChange=${(e) => onChange(e.target.value)} />`
        : html`<input value=${value || ''} onChange=${(e) => onChange(e.target.value)} />`}
    </label>`;
  }

  // Keeps what is typed, commas and all, and hands back a clean list.
  function ListField({ label, value, onChange }) {
    var [text, setText] = useState((value || []).join(', '));
    return html`<${Field} label=${label} value=${text} onChange=${(t) => { setText(t); onChange(list(t)); }} />`;
  }

  function Check({ label, checked, onChange }) {
    return html`<label className="check"><input type="checkbox" checked=${checked} onChange=${(e) => onChange(e.target.checked)} /> ${label}</label>`;
  }

  // Cuts the middle square out of a picture and shrinks it, so it can be saved with the profile.
  function shrink(file) {
    return new Promise((resolve, reject) => {
      var img = new Image();
      var url = URL.createObjectURL(file);
      img.onload = () => {
        var side = Math.min(img.naturalWidth, img.naturalHeight);
        var canvas = document.createElement('canvas');
        canvas.width = canvas.height = 256;
        var pen = canvas.getContext('2d');
        pen.fillStyle = '#fff'; // see-through parts turn white, not black
        pen.fillRect(0, 0, 256, 256);
        pen.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 256, 256);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error()); };
      img.src = url;
    });
  }

  function Photo({ value, onChange }) {
    var input = React.useRef(null);
    var [note, setNote] = useState('');
    var [error, setError] = useState('');
    async function fromGithub() {
      setNote(''); setError('');
      try {
        var response = await fetch('https://api.github.com/users/' + window.Portfolio.githubUser, { cache: 'no-store' });
        if (!response.ok) throw new Error();
        onChange((await response.json()).avatar_url + '&s=200');
        setNote('Using your GitHub photo. Press Save to keep it.');
      } catch (e) {
        setError('GitHub did not answer. Try again in a few minutes.');
      }
    }
    async function upload(event) {
      var file = event.target.files[0];
      event.target.value = ''; // so the same file can be picked again
      if (!file) return;
      setNote(''); setError('');
      try {
        onChange(await shrink(file));
        setNote('New photo added. Press Save to keep it.');
      } catch (e) {
        setError('That file could not be read. Try a JPG or PNG picture.');
      }
    }
    return html`
      <div className="photo">
        ${value && html`<img key=${value} src=${value} alt="Your photo" width="88" height="88" />`}
        <div>
          <p className="row">
            <button type="button" className="filter" onClick=${fromGithub}>Use GitHub photo</button>
            <button type="button" className="filter" onClick=${() => input.current.click()}>Upload new photo</button>
          </p>
          <input ref=${input} type="file" accept="image/*" hidden onChange=${upload} />
          ${note && html`<p className="hint" role="status">${note}</p>`}
          ${error && html`<p className="error" role="alert">${error}</p>`}
        </div>
      </div>`;
  }

  function ProjectForm({ project: p, change, move, remove, open }) {
    var set = (key) => (value) => change(Object.assign({}, p, { [key]: value }));
    return html`
      <details className="panel" open=${open}>
        <summary><i className="dot" style=${{ background: p.color || '#7c6cf0' }}></i>${p.name || 'New project'} ${p.hidden && html`<em>hidden</em>`}</summary>
        <${Check} label="Show this project to visitors" checked=${!p.hidden} onChange=${(v) => set('hidden')(!v)} />
        <${Field} label="Name" value=${p.name} onChange=${set('name')} />
        <${Field} label="Description" value=${p.description} onChange=${set('description')} area />
        <${ListField} label="Categories (comma between each)" value=${p.categories} onChange=${set('categories')} />
        <${ListField} label="Technologies (comma between each)" value=${p.tags} onChange=${set('tags')} />
        <${Field} label="Live app link" value=${p.live} onChange=${set('live')} />
        <${Field} label="Code link (empty = no button)" value=${p.code} onChange=${set('code')} />
        <${Field} label="Picture (images/name.jpg or a https:// address)" value=${p.image} onChange=${set('image')} />
        <${Field} label="Card colour, such as #2f9b6b" value=${p.color} onChange=${set('color')} />
        <p className="row">
          <button type="button" className="filter" onClick=${() => move(-1)}>Move up</button>
          <button type="button" className="filter" onClick=${() => move(1)}>Move down</button>
          <button type="button" className="filter danger" onClick=${() => { if (confirm('Delete ' + (p.name || 'this project') + '?')) remove(); }}>Delete</button>
        </p>
      </details>`;
  }

  function Import({ projects, add }) {
    var [repos, setRepos] = useState(null);
    var [error, setError] = useState('');
    async function fetchRepos() {
      setError('');
      try {
        var response = await fetch('https://api.github.com/users/' + window.Portfolio.githubUser + '/repos?per_page=100&sort=updated');
        if (!response.ok) throw new Error();
        setRepos((await response.json()).filter((r) => !r.fork && r.name !== window.Portfolio.githubUser + '.github.io'));
      } catch (e) {
        setError('GitHub did not answer. Try again in a few minutes.');
      }
    }
    var added = (r) => projects.some((p) => p.code === r.html_url);
    function toProject(r) {
      return {
        name: r.name, description: r.description || '', categories: [], tags: r.language ? [r.language] : [],
        live: r.homepage || (r.has_pages ? 'https://' + window.Portfolio.githubUser + '.github.io/' + r.name + '/' : ''),
        code: r.html_url, image: '', color: '', hidden: true,
      };
    }
    return html`
      <section className="panel">
        <h3>Import from GitHub</h3>
        <p className="hint">Lists your public repositories. An imported project starts hidden, so you can tidy it first.</p>
        <button type="button" className="button small" onClick=${fetchRepos}>Fetch my repositories</button>
        ${error && html`<p class="error" role="alert">${error}</p>`}
        ${repos && html`<ul className="repos">${repos.map((r) => html`
          <li key=${r.id}><span>${r.name}</span>
            ${added(r) ? html`<em>already added</em>` : html`<button type="button" className="filter" onClick=${() => add(toProject(r))}>Add</button>`}
          </li>`)}</ul>`}
      </section>`;
  }

  var TABS = [['profile', 'Profile'], ['show', 'Show / hide'], ['projects', 'Projects'], ['github', 'GitHub']];

  function Editor({ start, save, preview }) {
    var [tab, setTab] = useState('profile');
    var [draft, setDraft] = useState(() => withIds(start));
    var [message, setMessage] = useState('');
    var [newest, setNewest] = useState(null);
    var profile = draft.profile;
    var projects = draft.projects;
    var setProfile = (key) => (value) => { setMessage(''); setDraft((d) => ({ profile: Object.assign({}, d.profile, { [key]: value }), projects: d.projects })); };
    var setProjects = (change) => { setMessage(''); setDraft((d) => ({ profile: d.profile, projects: change(d.projects) })); };

    function add(project) {
      var id = 'p' + Date.now() + '-' + nextId++;
      setNewest(id);
      setProjects((ps) => [...ps, Object.assign({ id: id }, project)]);
    }
    function move(index, step) {
      setProjects((ps) => {
        var to = index + step;
        if (to < 0 || to >= ps.length) return ps;
        var copy = ps.slice();
        copy.splice(to, 0, copy.splice(index, 1)[0]);
        return copy;
      });
    }
    async function onSave() {
      var names = projects.map((p) => (p.name || '').trim());
      if (names.some((n) => !n) || new Set(names).size !== names.length) {
        setTab('projects');
        return setMessage('Every project needs its own name.');
      }
      setMessage('Saving…');
      try {
        await save(draft);
        setMessage('Saved. Visitors see it now.');
      } catch (e) {
        setMessage('Not saved: ' + e.message);
      }
    }

    // Tabs are hidden rather than removed, so what was typed or fetched stays.
    return html`
      <div>
        <div className="toolbar">
          <div className="savebar">
            ${save
              ? html`<button type="button" className="button small" onClick=${onSave}>Save</button>`
              : html`<strong>Practice mode: nothing is saved until Firebase is connected (see SETUP.md).</strong>`}
            <button type="button" className="filter" onClick=${() => preview(draft)}>Preview</button>
            <span key=${message} className="message" role="status">${message}</span>
          </div>
          <nav className="tabs" aria-label="Editor sections" style=${{ '--at': TABS.findIndex((t) => t[0] === tab) }}>
            ${TABS.map(([key, label]) => html`
              <button key=${key} type="button" aria-pressed=${tab === key} onClick=${() => setTab(key)}>
                ${label}${key === 'projects' && html` <span key=${projects.length} className="count">${projects.length}</span>`}
              </button>`)}
          </nav>
        </div>

        <div className="tab" hidden=${tab !== 'profile'}>
          <section className="panel">
            <h3>My profile</h3>
            <${Field} label="Name" value=${profile.name} onChange=${setProfile('name')} />
            <${Field} label="Introduction" value=${profile.intro} onChange=${setProfile('intro')} area />
            <${Photo} value=${profile.photo} onChange=${setProfile('photo')} />
            <${Field} label="GitHub link" value=${profile.github} onChange=${setProfile('github')} />
            <${Field} label="LinkedIn link" value=${profile.linkedin} onChange=${setProfile('linkedin')} />
          </section>
        </div>

        <div className="tab" hidden=${tab !== 'show'}>
          <section className="panel">
            <h3>Parts of the page</h3>
            ${[['showPhoto', 'Photo'], ['showStats', 'Numbers'], ['showPictures', 'Floating pictures'], ['showGithub', 'GitHub button'], ['showLinkedin', 'LinkedIn button']]
              .map(([key, label]) => html`<${Check} key=${key} label=${label} checked=${profile[key]} onChange=${setProfile(key)} />`)}
          </section>
          <section className="panel">
            <h3>Projects</h3>
            ${projects.map((p) => html`<${Check} key=${p.id} label=${p.name || 'New project'} checked=${!p.hidden}
              onChange=${(v) => setProjects((ps) => ps.map((x) => (x.id === p.id ? Object.assign({}, x, { hidden: !v }) : x)))} />`)}
          </section>
        </div>

        <div className="tab" hidden=${tab !== 'projects'}>
          ${projects.map((p, i) => html`<${ProjectForm} key=${p.id} project=${p} open=${p.id === newest}
            change=${(next) => setProjects((ps) => ps.map((x) => (x.id === p.id ? next : x)))}
            move=${(step) => move(i, step)}
            remove=${() => setProjects((ps) => ps.filter((x) => x.id !== p.id))} />`)}
          <p><button type="button" className="button small" onClick=${() => add({ name: '', description: '', categories: [], tags: [], live: '', code: '', image: '', color: '' })}>+ New project</button></p>
        </div>

        <div className="tab" hidden=${tab !== 'github'}>
          <${Import} projects=${projects} add=${add} />
        </div>
      </div>`;
  }

  function Admin({ data, preview }) {
    var configured = !!window.FIREBASE_CONFIG;
    // Practice mode is only for a copy of the site opened on your own computer.
    var local = location.protocol === 'file:' || location.hostname === 'localhost';
    var [firebase, setFirebase] = useState(null);
    var [user, setUser] = useState(null);
    var [owned, setOwned] = useState(null);
    var [error, setError] = useState('');

    useEffect(() => {
      if (!configured) return;
      var stop;
      connect().then((f) => {
        setFirebase(f);
        stop = f.auth.onAuthStateChanged(f.session, async (u) => {
          setUser(u);
          setOwned(null);
          if (!u) return; // any message stays on screen
          setError('');
          try {
            // Only the owner is allowed to read this document.
            var snap = await f.store.getDoc(f.store.doc(f.db, 'portfolio', 'private'));
            setOwned(snap.exists() ? window.Portfolio.complete(JSON.parse(snap.data().json)) : data);
          } catch (e) {
            if (e.code !== 'permission-denied') return setError(e.message);
            setError("You don't have access. (Signed in as " + u.email + ")");
            f.auth.signOut(f.session);
          }
        });
      }).catch(() => setError('Firebase could not load. Check your connection and firebase-config.js.'));
      return () => stop && stop();
    }, []);

    async function save(draft) {
      var shown = { profile: draft.profile, projects: draft.projects.filter((p) => !p.hidden) };
      var batch = firebase.store.writeBatch(firebase.db);
      batch.set(firebase.store.doc(firebase.db, 'portfolio', 'private'), { json: JSON.stringify(draft) });
      batch.set(firebase.store.doc(firebase.db, 'portfolio', 'public'), { json: JSON.stringify(shown) });
      await batch.commit();
    }

    function signIn() {
      setError('');
      var google = new firebase.auth.GoogleAuthProvider();
      google.setCustomParameters({ prompt: 'select_account' }); // always ask which account
      firebase.auth.signInWithPopup(firebase.session, google).catch((e) => setError(
        e.code === 'auth/admin-restricted-operation' ? "You don't have access." : e.message));
    }

    return html`
      <main className="wrap admin">
        <p><a href="./">← Back to my portfolio</a></p>
        <h2>Edit portfolio</h2>
        ${error && html`<p class="error" role="alert">${error}</p>`}
        ${!configured && !local && html`
          <p><button type="button" className="button" disabled>Sign in with Google</button></p>
          <p>Sign-in is not set up yet, so the editor is closed.</p>`}
        ${!configured && local && html`<${Editor} start=${data} preview=${preview} />`}
        ${configured && !user && html`
          <section className="panel signin">
            <p className="lock" aria-hidden="true">🔒</p>
            <p className="hint">Only the owner can edit this portfolio.</p>
            <button type="button" className="button" disabled=${!firebase} onClick=${signIn}>Sign in with Google</button>
          </section>`}
        ${configured && user && html`<p><button type="button" className="filter" onClick=${() => firebase.auth.signOut(firebase.session)}>Sign out</button></p>`}
        ${configured && user && owned && html`<${Editor} start=${owned} save=${save} preview=${preview} />`}
      </main>`;
  }

  window.PortfolioAdmin = Admin;
})();
