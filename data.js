// Where the page's content comes from: Firebase once connected, otherwise projects.js.
(function () {
  var GITHUB_USER = 'lekharajfegade01';

  var profile = {
    name: 'Lekharaj Fegade',
    intro: 'I build web apps that run in the browser, on a computer or a phone.',
    photo: 'https://avatars.githubusercontent.com/u/253341500?v=4&s=200',
    github: 'https://github.com/' + GITHUB_USER,
    linkedin: 'https://www.linkedin.com/in/lekharaj-fegade/',
    showPhoto: true,
    showStats: true,
    showPictures: true,
    showGithub: true,
    showLinkedin: true,
  };

  function complete(data) {
    return {
      profile: Object.assign({}, profile, data && data.profile),
      projects: (data && data.projects) || window.PROJECTS,
    };
  }

  // Visitors read the public document over plain HTTPS, without loading the Firebase library.
  async function load() {
    var config = window.FIREBASE_CONFIG;
    if (!config) return complete();
    try {
      var url = 'https://firestore.googleapis.com/v1/projects/' + config.projectId +
        '/databases/(default)/documents/portfolio/public?key=' + config.apiKey;
      var stop = new AbortController();
      setTimeout(function () { stop.abort(); }, 5000);
      var response = await fetch(url, { signal: stop.signal, cache: 'no-store' });
      if (!response.ok) return complete();
      return complete(JSON.parse((await response.json()).fields.json.stringValue));
    } catch (error) {
      return complete();
    }
  }

  window.Portfolio = { githubUser: GITHUB_USER, load: load, complete: complete };
})();
