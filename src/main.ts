import './shell/theme.css';

// Phase 0 placeholder boot. Phase 1 replaces this with: registry → router → render.
const app = document.querySelector<HTMLDivElement>('#app');
if (!app) {
  throw new Error('#app root element missing from index.html');
}
app.innerHTML = `
  <main class="boot-placeholder">
    <h1>Web Game Portal</h1>
    <p>Phase 0 scaffold — no games yet.</p>
  </main>
`;
