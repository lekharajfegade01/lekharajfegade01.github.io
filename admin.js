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

  function Field({ label, value, onChange, area }) {
    return html`<label className="field"><span>${label}</span>
      ${area
        ? html`<textarea rows="3" value=${value || ''} onChange=${(e) => onChange(e.target.value)} />`
        : html`<input value=${value || ''} onChange=${(e) => onChange(e.target.value)} />`}
    </label>`;
  }

  // Several values chosen from a dropdown, with a way to type one that is not there yet.
  function Choices({ label, value, options, onChange }) {
    var [typing, setTyping] = useState(false);
    var [text, setText] = useState('');
    var chosen = value || [];
    var has = (name) => chosen.some((c) => c.toLowerCase() === name.toLowerCase());
    var left = options.filter((o) => !has(o));
    function addNew() {
      var name = text.trim();
      if (name && !has(name)) onChange([...chosen, options.find((o) => o.toLowerCase() === name.toLowerCase()) || name]);
      setText('');
      setTyping(false);
    }
    return html`
      <div className="field">
        <span>${label}</span>
        ${chosen.length > 0 && html`<ul className="chips">${chosen.map((c) => html`
          <li key=${c}>${c}<button type="button" aria-label=${'Remove ' + c} onClick=${() => onChange(chosen.filter((x) => x !== c))}>×</button></li>`)}</ul>`}
        <select aria-label=${label} value="" onChange=${(e) => {
          if (e.target.value === '+') setTyping(true);
          else if (e.target.value) onChange([...chosen, e.target.value]);
        }}>
          <option value="">Choose…</option>
          ${left.map((o) => html`<option key=${o} value=${o}>${o}</option>`)}
          <option value="+">+ Add new…</option>
        </select>
        ${typing && html`<div className="addnew">
          <input autoFocus aria-label=${'New ' + label} placeholder="Type a new one" value=${text} onChange=${(e) => setText(e.target.value)}
            onKeyDown=${(e) => { if (e.key === 'Enter') { e.preventDefault(); addNew(); } }} />
          <button type="button" className="filter" onClick=${addNew}>Add</button>
        </div>`}
      </div>`;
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

  async function myRepos() {
    var user = window.Portfolio.githubUser;
    var response = await fetch('https://api.github.com/users/' + user + '/repos?per_page=100&sort=updated', { cache: 'no-store' });
    if (!response.ok) throw new Error();
    return (await response.json()).filter((r) => !r.fork && r.name !== user + '.github.io');
  }

  function toProject(r) {
    var user = window.Portfolio.githubUser;
    return {
      name: r.name, description: r.description || '', categories: [], tags: r.language ? [r.language] : [],
      live: r.homepage || (r.has_pages ? 'https://' + user + '.github.io/' + r.name + '/' : ''),
      code: r.html_url, image: '', color: '', hidden: true,
    };
  }

  // Fetches the repositories and hands back the one chosen.
  function RepoPicker({ value, pick }) {
    var [repos, setRepos] = useState(null);
    var [error, setError] = useState('');
    async function load() {
      setError('');
      try {
        setRepos(await myRepos());
      } catch (e) {
        setError('GitHub did not answer. Try again in a few minutes.');
      }
    }
    return html`
      <div className="picker">
        ${repos
          ? html`<label className="field"><span>Pick a repository</span>
              <select value=${repos.some((r) => r.html_url === value) ? value : ''}
                onChange=${(e) => { var repo = repos.find((r) => r.html_url === e.target.value); if (repo) pick(repo); }}>
                <option value="">Choose…</option>
                ${repos.map((r) => html`<option key=${r.id} value=${r.html_url}>${r.name}</option>`)}
              </select></label>`
          : html`<button type="button" className="filter" onClick=${load}>Fetch my repositories</button>`}
        ${error && html`<p className="error" role="alert">${error}</p>`}
      </div>`;
  }

  // What a project's repository now says differently. Descriptions are handled apart, so they can be asked about.
  function updates(p, repos) {
    var plain = (url) => (url || '').replace(/\/+$/, '').toLowerCase();
    var repo = repos.find((r) => plain(r.html_url) === plain(p.code));
    if (!repo) return null;
    var found = toProject(repo);
    var next = {};
    if (found.live && found.live !== p.live) next.live = found.live;
    var tags = found.tags.filter((t) => !(p.tags || []).some((x) => x.toLowerCase() === t.toLowerCase()));
    if (tags.length) next.tags = [...(p.tags || []), ...tags];
    var description = found.description && found.description !== p.description ? found.description : '';
    return { next: next, description: description };
  }

  var CATEGORIES = ['Education', 'Finance', 'Real estate', 'Tools', 'Games'];
  var TECHNOLOGIES = ['HTML', 'CSS', 'JavaScript', 'TypeScript', 'React', 'Node.js', 'Python', 'Firebase'];

  var COLOURS = ['#7c6cf0', '#5b6cf0', '#2f9bd6', '#20a89d', '#2f9b6b', '#f0b429', '#f08a4b', '#e5484d', '#d65db1', '#64748b'];

  // Ready-made colours, plus the browser's own palette for any other.
  function ColourPick({ value, onChange }) {
    var current = (value || COLOURS[0]).toLowerCase();
    return html`
      <div className="field">
        <span>Card colour</span>
        <div className="swatches">
          ${COLOURS.map((c) => html`<button key=${c} type="button" style=${{ background: c }} aria-label=${'Colour ' + c}
            aria-pressed=${current === c} onClick=${() => onChange(c)} />`)}
          <label className="custom">Any colour
            <input type="color" value=${/^#[0-9a-f]{6}$/.test(current) ? current : COLOURS[0]} onChange=${(e) => onChange(e.target.value)} />
          </label>
        </div>
      </div>`;
  }

  // One project on its own. Nothing changes in the list until Save is pressed.
  function ProjectForm({ project: p, projects, isNew, busy, change, save, cancel, remove }) {
    var set = (key) => (value) => change(Object.assign({}, p, { [key]: value }));
    function pick(repo) {
      var found = toProject(repo);
      var next = Object.assign({}, p, { code: found.code });
      ['name', 'description', 'live'].forEach((key) => { if (!next[key]) next[key] = found[key]; });
      if (!(next.tags || []).length) next.tags = found.tags;
      change(next);
    }
    // The usual choices, plus everything already used on any project.
    var options = (key, usual) => Array.from(new Set([...usual, ...projects.concat(p).flatMap((x) => x[key] || [])])).sort((a, b) => a.localeCompare(b));
    return html`
      <form className="panel" onSubmit=${(e) => { e.preventDefault(); save(); }}>
        <h3>${isNew ? 'New project' : p.name || 'Project'}</h3>
        <${Check} label="Show this project to visitors" checked=${!p.hidden} onChange=${(v) => set('hidden')(!v)} />
        <${Field} label="Name" value=${p.name} onChange=${set('name')} />
        <${Field} label="Description" value=${p.description} onChange=${set('description')} area />
        <${Choices} label="Categories" value=${p.categories} options=${options('categories', CATEGORIES)} onChange=${set('categories')} />
        <${Choices} label="Technologies" value=${p.tags} options=${options('tags', TECHNOLOGIES)} onChange=${set('tags')} />
        <${Field} label="Live app link" value=${p.live} onChange=${set('live')} />
        <${Field} label="Code link (empty = no button)" value=${p.code} onChange=${set('code')} />
        <${RepoPicker} value=${p.code} pick=${pick} />
        <${Field} label="Picture (images/name.jpg or a https:// address)" value=${p.image} onChange=${set('image')} />
        <${ColourPick} value=${p.color} onChange=${set('color')} />
        <p className="row">
          <button type="submit" className="button small" disabled=${busy}>Save project</button>
          <button type="button" className="filter" onClick=${cancel}>Cancel</button>
          ${!isNew && html`<button type="button" className="filter danger" disabled=${busy} onClick=${() => { if (confirm('Delete ' + (p.name || 'this project') + '?')) remove(); }}>Delete</button>`}
        </p>
      </form>`;
  }

  function Import({ projects, add }) {
    var [repos, setRepos] = useState(null);
    var [error, setError] = useState('');
    async function load() {
      setError('');
      try {
        setRepos(await myRepos());
      } catch (e) {
        setError('GitHub did not answer. Try again in a few minutes.');
      }
    }
    var added = (r) => projects.some((p) => p.code === r.html_url);
    return html`
      <section className="panel">
        <h3>Import from GitHub</h3>
        <p className="hint">Lists your public repositories. An imported project starts hidden, so you can tidy it first.</p>
        <button type="button" className="button small" onClick=${load}>Fetch my repositories</button>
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
    var [form, setForm] = useState(null); // the project being edited, or null for the list
    var [busy, setBusy] = useState(false);
    var profile = draft.profile;
    var projects = draft.projects;
    var setProfile = (key) => (value) => { setMessage(''); setDraft((d) => ({ profile: Object.assign({}, d.profile, { [key]: value }), projects: d.projects })); };
    var setProjects = (change) => { setMessage(''); setDraft((d) => ({ profile: d.profile, projects: change(d.projects) })); };

    var newId = () => 'p' + Date.now() + '-' + nextId++;
    function add(project) {
      var id = newId();
      setProjects((ps) => [...ps, Object.assign({ id: id }, project)]);
    }
    function open(project) {
      setMessage('');
      setForm(project || { id: newId(), name: '', description: '', categories: [], tags: [], live: '', code: '', image: '', color: '' });
      window.scrollTo(0, 0);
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
    var badNames = (ps) => {
      var names = ps.map((p) => (p.name || '').trim());
      return names.some((n) => !n) || new Set(names).size !== names.length;
    };
    // Brings every project up to date with its repository. Nothing is saved until Save is pressed.
    async function refetch() {
      setBusy(true);
      setMessage('Checking GitHub…');
      try {
        var repos = await myRepos();
        var found = new Map(projects.map((p) => [p.id, updates(p, repos)]).filter((x) => x[1]));
        var differ = projects.filter((p) => p.description && found.get(p.id) && found.get(p.id).description);
        var replace = differ.length > 0 && confirm('GitHub has a different description for ' +
          differ.map((p) => p.name).join(', ') + '. Replace yours?\n\nCancel keeps your own text.');
        var changed = [];
        var after = (p) => {
          var u = found.get(p.id);
          if (!u) return p;
          var next = Object.assign({}, u.next);
          if (u.description && (!p.description || replace)) next.description = u.description;
          return Object.keys(next).length ? Object.assign({}, p, next) : p;
        };
        projects.forEach((p) => { if (after(p) !== p) changed.push(p.name); });
        setProjects((ps) => ps.map(after));
        setMessage(changed.length ? 'Updated ' + changed.join(', ') + '. Press Save to keep it.' : 'Everything is up to date.');
      } catch (e) {
        setMessage('GitHub did not answer. Try again in a few minutes.');
      } finally {
        setBusy(false);
      }
    }

    // Saves everything; true when it worked.
    async function keep(next) {
      if (!save) return true; // practice mode
      setBusy(true);
      setMessage('Saving…');
      try {
        await save(next);
        setMessage('Saved. Visitors see it now.');
        return true;
      } catch (e) {
        setMessage('Not saved: ' + e.message);
        return false;
      } finally {
        setBusy(false);
      }
    }
    async function onSave() {
      if (badNames(projects)) {
        setTab('projects');
        return setMessage('Every project needs its own name.');
      }
      await keep(draft);
    }
    // Saves the list with the open project changed, added or removed, then goes back to the list.
    async function finish(ps) {
      var next = { profile: profile, projects: ps };
      if (!(await keep(next))) return;
      setDraft(next);
      setForm(null);
      window.scrollTo(0, 0);
    }
    var isNew = form && !projects.some((p) => p.id === form.id);
    function saveForm() {
      var ps = isNew ? [...projects, form] : projects.map((p) => (p.id === form.id ? form : p));
      if (badNames(ps)) return setMessage('Every project needs its own name.');
      finish(ps);
    }
    var inForm = tab === 'projects' && form;

    // Tabs are hidden rather than removed, so what was typed or fetched stays.
    return html`
      <div>
        <div className="toolbar">
          <div className="savebar">
            ${!save && html`<strong>Practice mode: nothing is saved until Firebase is connected (see SETUP.md).</strong>`}
            ${save && !inForm && html`<button type="button" className="button small" disabled=${busy} onClick=${onSave}>Save</button>`}
            ${!inForm && html`<button type="button" className="filter" onClick=${() => preview(draft)}>Preview</button>`}
            ${!inForm && html`<button type="button" className="filter" disabled=${busy} onClick=${refetch}>↻ Refetch</button>`}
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
              onChange=${(v) => {
                setProjects((ps) => ps.map((x) => (x.id === p.id ? Object.assign({}, x, { hidden: !v }) : x)));
                setForm((f) => f && (f.id === p.id ? Object.assign({}, f, { hidden: !v }) : f));
              }} />`)}
          </section>
        </div>

        <div className="tab" hidden=${tab !== 'projects'}>
          ${form
            ? html`<${ProjectForm} key=${form.id} project=${form} projects=${projects} isNew=${isNew} busy=${busy}
                change=${(next) => { setMessage(''); setForm(next); }}
                save=${saveForm}
                cancel=${() => { setMessage(''); setForm(null); }}
                remove=${() => finish(projects.filter((p) => p.id !== form.id))} />`
            : html`
              <p key="new"><button type="button" className="button small" onClick=${() => open()}>+ New project</button></p>
              <details key="list" className="panel" open>
                <summary>Project list (${projects.length})</summary>
              <ul className="list">
                ${projects.map((p, i) => html`
                  <li key=${p.id}>
                    <button type="button" className="item" onClick=${() => open(p)}>
                      <i className="dot" style=${{ background: p.color || '#7c6cf0' }}></i>${p.name || 'No name'} ${p.hidden && html`<em>hidden</em>`}
                    </button>
                    <button type="button" className="filter" aria-label=${'Move ' + p.name + ' up'} disabled=${i === 0} onClick=${() => move(i, -1)}>↑</button>
                    <button type="button" className="filter" aria-label=${'Move ' + p.name + ' down'} disabled=${i === projects.length - 1} onClick=${() => move(i, 1)}>↓</button>
                  </li>`)}
              </ul>
              </details>`}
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
