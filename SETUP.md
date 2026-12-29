# Turn on saving in the editor

The editor is at `https://lekharajfegade01.github.io/#admin`.

1. Open <https://console.firebase.google.com> and create a **new** project (keep it separate from your other apps, so their rules stay untouched). Google Analytics is not needed.
2. **Authentication** > Get started > Sign-in method > enable **Google**.
3. **Authentication** > Settings > Authorized domains > add `lekharajfegade01.github.io`.
4. **Firestore Database** > Create database > choose a location near you > **production mode**.
5. Firestore > **Rules**: paste `firestore.rules`, put your Google email in place of `YOUR-EMAIL`, then **Publish**.
6. Project settings (gear) > Your apps > Web (`</>`) > register, and copy the `firebaseConfig` values into
   `firebase-config.js` in place of `null`. Commit and push.
7. Open `#admin`, sign in, and press **Save** once.

After that, visitors see what you saved. `projects.js` is only used if Firebase cannot be reached,
so remove anything from it that must stay hidden.
