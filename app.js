// ── 1. Constants ──────────────────────────
const BASE_URL = 'https://api.github.com';

const LANG_COLORS = {
  JavaScript: '#f1e05a', TypeScript: '#3178c6', Python: '#3572A5',
  HTML: '#e34c26', CSS: '#563d7c', Java: '#b07219', C: '#555555',
  'C++': '#f34b7d', Ruby: '#701516', Go: '#00ADD8', Rust: '#dea584',
  Shell: '#89e051', PHP: '#4F5D95', Swift: '#F05138', Kotlin: '#A97BFF',
};

// ── 2. DOM Elements ───────────────────────
const input    = document.getElementById('username-input');
const searchBtn = document.getElementById('search-btn');
const app      = document.getElementById('app');
const hints    = document.querySelectorAll('.hint');

// Modal elements
const overlay     = document.getElementById('modal-overlay');
const modalTitle  = document.getElementById('modal-title');
const modalStats  = document.getElementById('modal-stats');
const modalTree   = document.getElementById('modal-tree');
const modalReadme = document.getElementById('modal-readme');
const modalTopics = document.getElementById('modal-topics');
const modalGhLink = document.getElementById('modal-gh-link');

// ── 3. Compare State ──────────────────────
let compareMode  = false;
let compareUsers = [];
let allRepos     = [];

// ── 4. Event Listeners ────────────────────
searchBtn.addEventListener('click', handleSearch);
input.addEventListener('keydown', (e) => { if (e.key === 'Enter') handleSearch(); });
hints.forEach(hint => {
  hint.addEventListener('click', () => {
    input.value = hint.textContent.trim();
    handleSearch();
  });
});

document.getElementById('modal-close').addEventListener('click', closeModal);
document.getElementById('modal-close-btn').addEventListener('click', closeModal);
overlay.addEventListener('click', (e) => { if (e.target === overlay) closeModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

document.getElementById('compare-btn').addEventListener('click', () => {
  compareMode = !compareMode;
  compareUsers = [];
  const btn = document.getElementById('compare-btn');
  if (compareMode) {
    btn.textContent       = '✕ Cancel compare';
    btn.style.borderColor = '#cf222e';
    btn.style.color       = '#cf222e';
    showMessage('Compare mode on — search first user');
  } else {
    btn.textContent       = '⚖️ Compare two users';
    btn.style.borderColor = '#d0d7de';
    btn.style.color       = '#57606a';
    app.innerHTML = '';
  }
});

// ── 5. Handle Search ──────────────────────
function handleSearch() {
  const username = input.value.trim();
  if (!username) { showError('Please enter a GitHub username.'); return; }
  loadProfile(username);
}

// ── 6. Main Fetch Function ─────────────────
async function loadProfile(username) {

  // ── Compare mode ──
  if (compareMode) {
    if (compareUsers.find(u => u.login === username)) {
      showMessage('This user is already added!');
      return;
    }
    showLoading();
    try {
      const [userRes, reposRes] = await Promise.all([
        fetch(`${BASE_URL}/users/${username}`),
        fetch(`${BASE_URL}/users/${username}/repos?per_page=100&sort=updated`)
      ]);
      if (userRes.status === 404) { showError(`"${username}" not found.`); return; }
      if (userRes.status === 403) { showError('Rate limit hit. Try again later.'); return; }
      const user  = await userRes.json();
      const repos = await reposRes.json();
      compareUsers.push({ user, repos });

      if (compareUsers.length === 1) {
        showMessage(`✅ ${username} added! Now search the second user.`);
      } else {
        renderCompare(compareUsers[0], compareUsers[1]);
        compareMode = false;
        const btn = document.getElementById('compare-btn');
        btn.textContent       = '⚖️ Compare two users';
        btn.style.borderColor = '#d0d7de';
        btn.style.color       = '#57606a';
      }
    } catch { showError('Network error. Check your connection.'); }
    return;
  }

  // ── Normal mode ──
  showLoading();
  try {
    const [userRes, reposRes] = await Promise.all([
      fetch(`${BASE_URL}/users/${username}`),
      fetch(`${BASE_URL}/users/${username}/repos?per_page=100&sort=updated`)
    ]);

    if (userRes.status === 404) {
      showError(`User "${username}" not found. Check the username and try again.`);
      return;
    }
    if (userRes.status === 403) {
      const resetUnix = userRes.headers.get('X-RateLimit-Reset');
      const resetTime = new Date(resetUnix * 1000).toLocaleTimeString();
      showError(`Rate limit reached. Please try again after ${resetTime}.`);
      return;
    }
    if (!userRes.ok) { showError(`Something went wrong. Status: ${userRes.status}`); return; }

    const user  = await userRes.json();
    const repos = await reposRes.json();

    saveRecent(username, user.avatar_url);
    renderAll(user, repos);

  } catch (err) {
    showError('Network error. Please check your connection and try again.');
  }
}

// ── 7. Render All ─────────────────────────
function renderAll(user, repos) {
  app.innerHTML = '';
  renderProfile(user);
  renderStats(repos);          // ✅ stats cards
  renderLanguages(repos);      // ✅ language bar
  renderExportCard(user, repos); // ✅ export/share card
  renderFollowers(user);       // ✅ followers grid
  renderRepos(repos);          // ✅ repo list (only once, at bottom)
}

// ── 8. Render Profile Card ────────────────
function renderProfile(user) {
  const card = document.createElement('div');
  card.className = 'profile';
  card.innerHTML = `
    <img src="${user.avatar_url}" alt="${user.login}'s avatar" />
    <div class="profile-info">
      <div class="profile-name">${user.name || user.login}</div>
      ${user.bio ? `<div class="profile-bio">${user.bio}</div>` : ''}
      <div class="stats">
        <span>👥 <strong>${formatNumber(user.followers)}</strong> followers</span>
        <span>➕ <strong>${formatNumber(user.following)}</strong> following</span>
        <span>📁 <strong>${user.public_repos}</strong> repos</span>
        ${user.location ? `<span>📍 ${user.location}</span>` : ''}
        <span><a href="${user.html_url}" target="_blank" rel="noopener">View on GitHub ↗</a></span>
      </div>
    </div>
  `;
  app.appendChild(card);
}

// ── 9. Stats Cards ────────────────────────
function renderStats(repos) {
  if (repos.length === 0) return;

  const totalStars = repos.reduce((s, r) => s + r.stargazers_count, 0);
  const totalForks = repos.reduce((s, r) => s + r.forks_count, 0);
  const mostStarred = repos.reduce((best, r) =>
    r.stargazers_count > best.stargazers_count ? r : best, repos[0]);

  const langCount = {};
  repos.forEach(r => { if (r.language) langCount[r.language] = (langCount[r.language] || 0) + 1; });
  const topLang = Object.entries(langCount).sort((a, b) => b[1] - a[1])[0];

  const section = document.createElement('div');
  section.className = 'stats-section';
  section.innerHTML = `
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">Total stars</div>
        <div class="stat-value">${formatNumber(totalStars)}</div>
        <div class="stat-sub">across ${repos.length} repos</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Most starred</div>
        <div class="stat-value">${mostStarred.name}</div>
        <div class="stat-sub">⭐ ${formatNumber(mostStarred.stargazers_count)}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Top language</div>
        <div class="stat-value">${topLang ? topLang[0] : '—'}</div>
        <div class="stat-sub">${topLang ? topLang[1] + ' repos' : ''}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Total forks</div>
        <div class="stat-value">${formatNumber(totalForks)}</div>
        <div class="stat-sub">across all repos</div>
      </div>
    </div>
  `;
  app.appendChild(section);
}

// ── 10. Language Bar ──────────────────────
function renderLanguages(repos) {
  const langCount = {};
  repos.forEach(repo => {
    if (repo.language) langCount[repo.language] = (langCount[repo.language] || 0) + 1;
  });
  if (Object.keys(langCount).length === 0) return;

  const sorted = Object.entries(langCount).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const total  = sorted.reduce((sum, [, count]) => sum + count, 0);

  const barSegments = sorted.map(([lang, count]) => {
    const pct   = ((count / total) * 100).toFixed(1);
    const color = LANG_COLORS[lang] || '#888780';
    return `<div style="width:${pct}%;background:${color};"></div>`;
  }).join('');

  const labels = sorted.map(([lang, count]) => {
    const pct   = ((count / total) * 100).toFixed(1);
    const color = LANG_COLORS[lang] || '#888780';
    return `
      <span>
        <span class="lang-dot" style="background:${color};"></span>
        ${lang} ${pct}%
      </span>`;
  }).join('');

  const section = document.createElement('div');
  section.className = 'lang-section';
  section.innerHTML = `
    <h3>Languages</h3>
    <div class="lang-bar">${barSegments}</div>
    <div class="lang-labels">${labels}</div>
  `;
  app.appendChild(section);
}

// ── 11. Export / Share Card ───────────────
function renderExportCard(user, repos) {
  const totalStars = repos.reduce((s, r) => s + r.stargazers_count, 0);
  const totalForks = repos.reduce((s, r) => s + r.forks_count, 0);

  const langCount = {};
  repos.forEach(r => { if (r.language) langCount[r.language] = (langCount[r.language] || 0) + 1; });
  const topLang = Object.entries(langCount).sort((a, b) => b[1] - a[1])[0]?.[0] || '—';

  const card = document.createElement('div');
  card.innerHTML = `
    <div id="export-card" style="border:1px solid #e1e4e8;border-radius:12px;
      overflow:hidden;margin-bottom:1rem;max-width:500px;">
      <div style="background:#0969da;padding:16px;display:flex;gap:12px;align-items:center;">
        <img src="${user.avatar_url}" style="width:52px;height:52px;
          border-radius:50%;border:2px solid rgba(255,255,255,0.4);" />
        <div>
          <div style="font-size:15px;font-weight:600;color:#fff;">${user.name || user.login}</div>
          <div style="font-size:11px;color:#b5d4f4;margin-top:2px;">
            ${user.bio ? user.bio.slice(0, 60) : ''}${user.location ? ' · ' + user.location : ''}
          </div>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);
        background:#fff;padding:12px 0;border-bottom:1px solid #e1e4e8;">
        ${[['Followers', formatNumber(user.followers)], ['Repos', user.public_repos],
           ['Stars', formatNumber(totalStars)], ['Top Lang', topLang]]
          .map(([label, val]) => `
            <div style="text-align:center;">
              <div style="font-size:16px;font-weight:600;color:#1a1a2e;">${val}</div>
              <div style="font-size:10px;color:#57606a;">${label}</div>
            </div>`).join('')}
      </div>
      <div style="padding:8px 16px;background:#f6f8fa;
        display:flex;justify-content:space-between;align-items:center;">
        <span style="font-size:11px;color:#57606a;">github.com/${user.login}</span>
        <button onclick="downloadCard()"
          style="padding:5px 14px;background:#0969da;color:#fff;
          border:none;border-radius:6px;font-size:12px;cursor:pointer;">
          Download PNG
        </button>
      </div>
    </div>
  `;
  app.appendChild(card);
}

async function downloadCard() {
  const card   = document.getElementById('export-card');
  const canvas = await html2canvas(card, { scale: 2, useCORS: true });
  const link   = document.createElement('a');
  link.download = 'github-profile.png';
  link.href     = canvas.toDataURL('image/png');
  link.click();
}

// ── 12. Followers Grid ────────────────────
async function renderFollowers(user) {
  if (user.followers === 0) return;

  const section = document.createElement('div');
  section.style.cssText = 'margin-bottom:1rem;';
  section.innerHTML = `
    <div style="display:flex;justify-content:space-between;
      align-items:center;margin-bottom:8px;font-size:0.85rem;color:#57606a;">
      <span>Followers (${formatNumber(user.followers)})</span>
      <button id="toggle-followers" style="background:none;border:1px solid #d0d7de;
        border-radius:6px;padding:3px 10px;font-size:0.78rem;
        cursor:pointer;color:#57606a;">Show</button>
    </div>
    <div id="followers-grid" style="display:none;"></div>
  `;
  app.appendChild(section);

  document.getElementById('toggle-followers').addEventListener('click', async function () {
    const grid = document.getElementById('followers-grid');
    if (grid.style.display === 'none') {
      this.textContent = 'Hide';
      grid.style.display = 'grid';
      grid.style.cssText += 'grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:8px;';
      if (grid.innerHTML) return;

      grid.innerHTML = '<div style="color:#57606a;font-size:0.82rem;padding:8px;">Loading...</div>';
      try {
        const res  = await fetch(`${BASE_URL}/users/${user.login}/followers?per_page=24`);
        const list = await res.json();
        grid.innerHTML = list.map(f => `
          <div onclick="input.value='${f.login}';handleSearch()"
            style="background:#fff;border:1px solid #e1e4e8;border-radius:10px;
            padding:10px;text-align:center;cursor:pointer;transition:border-color .2s;"
            onmouseover="this.style.borderColor='#0969da'"
            onmouseout="this.style.borderColor='#e1e4e8'">
            <img src="${f.avatar_url}" style="width:36px;height:36px;
              border-radius:50%;margin-bottom:6px;" />
            <div style="font-size:11px;font-weight:600;color:#1a1a2e;
              white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${f.login}
            </div>
          </div>`).join('');
      } catch {
        grid.innerHTML = '<div style="color:#cf222e;font-size:0.82rem;">Could not load followers.</div>';
      }
    } else {
      this.textContent = 'Show';
      grid.style.display = 'none';
    }
  });
}

// ── 13. Repos (single definition) ────────
function renderRepos(repos) {
  allRepos = repos;

  const controls = document.createElement('div');
  controls.className = 'repo-controls';
  controls.innerHTML = `
    <span>${repos.length} repositories</span>
    <div style="display:flex;gap:8px;">
      <input type="text" id="repo-filter" placeholder="Filter by name..."
        style="padding:4px 10px;font-size:0.82rem;border:1px solid #d0d7de;
        border-radius:6px;background:#fff;color:#1a1a2e;width:160px;" />
      <select id="sort-select">
        <option value="updated">Recently updated</option>
        <option value="stars">Most stars</option>
        <option value="name">Name (A–Z)</option>
      </select>
    </div>
  `;
  app.appendChild(controls);

  const container = document.createElement('div');
  container.id = 'repos-container';
  app.appendChild(container);

  document.getElementById('sort-select').addEventListener('change', applyFilters);
  document.getElementById('repo-filter').addEventListener('input', applyFilters);
  applyFilters();
}

function applyFilters() {
  const sortBy     = document.getElementById('sort-select').value;
  const filterText = document.getElementById('repo-filter').value.toLowerCase();

  let filtered = allRepos.filter(r =>
    r.name.toLowerCase().includes(filterText) ||
    (r.description && r.description.toLowerCase().includes(filterText))
  );

  filtered.sort((a, b) => {
    if (sortBy === 'stars') return b.stargazers_count - a.stargazers_count;
    if (sortBy === 'name')  return a.name.localeCompare(b.name);
    return new Date(b.updated_at) - new Date(a.updated_at);
  });

  const container = document.getElementById('repos-container');
  container.innerHTML = '';

  if (filtered.length === 0) {
    container.innerHTML = `<div class="state-msg">No repositories match "<strong>${filterText}</strong>"</div>`;
    return;
  }

  filtered.forEach(repo => {
    const card  = document.createElement('div');
    card.className = 'repo-card';
    const color = LANG_COLORS[repo.language] || '#888780';
    card.innerHTML = `
      <h3>
        <a href="${repo.html_url}" target="_blank" rel="noopener">${repo.name}</a>
        <span class="repo-detail-btn" data-index="${allRepos.indexOf(repo)}"
          style="font-size:0.72rem;color:#0969da;cursor:pointer;margin-left:8px;
          font-weight:400;">Details →</span>
      </h3>
      ${repo.description
        ? `<p>${repo.description}</p>`
        : `<p style="font-style:italic;">No description</p>`}
      <div class="repo-meta">
        ${repo.language ? `
          <span class="lang-badge">
            <span style="display:inline-block;width:8px;height:8px;border-radius:50%;
              background:${color};margin-right:4px;vertical-align:middle;"></span>
            ${repo.language}
          </span>` : ''}
        <span>⭐ ${formatNumber(repo.stargazers_count)}</span>
        <span>🍴 ${formatNumber(repo.forks_count)}</span>
        <span>🕒 ${formatDate(repo.updated_at)}</span>
      </div>
    `;
    container.appendChild(card);
  });

  // Repo detail modal triggers
  container.querySelectorAll('.repo-detail-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      openRepoDetail(allRepos[parseInt(btn.dataset.index)]);
    });
  });
}

// ── 14. Repo Detail Modal ─────────────────
function closeModal() { overlay.style.display = 'none'; }
function openModal()  { overlay.style.display = 'flex'; }

async function openRepoDetail(repo) {
  modalTitle.textContent = `${repo.owner.login} / ${repo.name}`;
  modalGhLink.href       = repo.html_url;
  modalStats.innerHTML   = '';
  modalTree.innerHTML    = '<div style="padding:12px;font-size:0.82rem;color:#57606a;">Loading...</div>';
  modalReadme.innerHTML  = '<div style="color:#57606a;font-size:0.85rem;">Loading README...</div>';
  modalTopics.innerHTML  = '';
  openModal();

  const statsData = [
    { label: 'Stars',   value: formatNumber(repo.stargazers_count) },
    { label: 'Forks',   value: formatNumber(repo.forks_count) },
    { label: 'Issues',  value: formatNumber(repo.open_issues_count) },
    { label: 'License', value: repo.license ? repo.license.spdx_id : '—' },
  ];
  modalStats.innerHTML = statsData.map(s => `
    <div style="padding:10px 14px;border-right:1px solid #e1e4e8;">
      <div style="font-size:0.72rem;color:#57606a;margin-bottom:3px;">${s.label}</div>
      <div style="font-size:0.95rem;font-weight:600;color:#1a1a2e;">${s.value}</div>
    </div>`).join('');

  if (repo.topics && repo.topics.length > 0) {
    modalTopics.innerHTML = repo.topics.map(t =>
      `<span style="font-size:0.75rem;padding:3px 10px;background:#ddf4ff;
        color:#0969da;border-radius:99px;">${t}</span>`
    ).join('');
  }

  try {
    const [contentsRes, readmeRes] = await Promise.all([
      fetch(`${BASE_URL}/repos/${repo.owner.login}/${repo.name}/contents/`),
      fetch(`${BASE_URL}/repos/${repo.owner.login}/${repo.name}/readme`)
    ]);

    if (contentsRes.ok) {
      const contents = await contentsRes.json();
      const sorted   = contents.sort((a, b) => {
        if (a.type === b.type) return a.name.localeCompare(b.name);
        return a.type === 'dir' ? -1 : 1;
      });
      modalTree.innerHTML = sorted.map(item => `
        <div style="display:flex;align-items:center;gap:8px;padding:6px 12px;
          font-size:0.82rem;color:#1a1a2e;cursor:default;">
          <span>${item.type === 'dir' ? '📁' : '📄'}</span>
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
            ${item.name}
          </span>
        </div>`).join('');
    } else {
      modalTree.innerHTML = '<div style="padding:12px;font-size:0.82rem;color:#57606a;">Could not load files.</div>';
    }

    if (readmeRes.ok) {
      const readmeData = await readmeRes.json();
      const decoded    = decodeURIComponent(
        atob(readmeData.content.replace(/\n/g, ''))
          .split('').map(c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join('')
      );
      modalReadme.innerHTML = simpleMarkdown(decoded);
    } else {
      modalReadme.innerHTML = '<div style="color:#57606a;font-style:italic;">No README found.</div>';
    }
  } catch {
    modalTree.innerHTML   = '<div style="padding:12px;color:#cf222e;font-size:0.82rem;">Error loading files.</div>';
    modalReadme.innerHTML = '<div style="color:#cf222e;">Error loading README.</div>';
  }
}

function simpleMarkdown(text) {
  const trimmed = text.length > 3000 ? text.slice(0, 3000) + '\n\n...' : text;
  return trimmed
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/^### (.+)$/gm, '<h3 style="font-size:0.95rem;font-weight:600;margin:12px 0 4px;">$1</h3>')
    .replace(/^## (.+)$/gm,  '<h2 style="font-size:1rem;font-weight:600;margin:14px 0 6px;color:#1a1a2e;">$1</h2>')
    .replace(/^# (.+)$/gm,   '<h1 style="font-size:1.1rem;font-weight:700;margin:0 0 10px;color:#1a1a2e;">$1</h1>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code style="font-family:monospace;font-size:0.8rem;background:#f6f8fa;padding:1px 5px;border-radius:4px;">$1</code>')
    .replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2" target="_blank" style="color:#0969da;">$1</a>')
    .replace(/^[-*] (.+)$/gm, '<li style="margin-left:16px;margin-bottom:2px;">$1</li>')
    .replace(/\n\n/g, '</p><p style="margin-bottom:8px;">')
    .replace(/\n/g, '<br>')
    .replace(/^/, '<p style="margin-bottom:8px;">')
    .replace(/$/, '</p>');
}

// ── 15. Compare Render ────────────────────
function renderCompare(a, b) {
  app.innerHTML = '';
  const starsA = a.repos.reduce((s, r) => s + r.stargazers_count, 0);
  const starsB = b.repos.reduce((s, r) => s + r.stargazers_count, 0);

  function topLang(repos) {
    const lc = {};
    repos.forEach(r => { if (r.language) lc[r.language] = (lc[r.language] || 0) + 1; });
    return Object.entries(lc).sort((a, b) => b[1] - a[1])[0]?.[0] || '—';
  }

  function statRow(label, val, isHigher) {
    return `
      <div style="display:flex;justify-content:space-between;
        padding:5px 0;border-bottom:0.5px solid #e1e4e8;color:#57606a;">
        <span>${label}</span>
        <span style="${isHigher ? 'color:#3B6D11;font-weight:600' : 'color:#1a1a2e'}">${val}</span>
      </div>`;
  }

  function col(data, repos, otherData, otherRepos) {
    const myStars    = repos.reduce((s, r) => s + r.stargazers_count, 0);
    const otherStars = otherRepos.reduce((s, r) => s + r.stargazers_count, 0);
    return `
      <div style="padding:16px;">
        <img src="${data.avatar_url}" style="width:48px;height:48px;
          border-radius:50%;margin-bottom:8px;border:1px solid #e1e4e8;" />
        <div style="font-size:14px;font-weight:600;color:#1a1a2e;margin-bottom:2px;">
          ${data.name || data.login}
        </div>
        <div style="font-size:11px;color:#57606a;margin-bottom:10px;line-height:1.4;">
          ${data.bio ? data.bio.slice(0, 60) : 'No bio'}
        </div>
        <div style="font-size:12px;">
          ${statRow('Followers', formatNumber(data.followers),    data.followers    > otherData.followers)}
          ${statRow('Repos',     data.public_repos,               data.public_repos > otherData.public_repos)}
          ${statRow('Stars',     formatNumber(myStars),           myStars           > otherStars)}
          ${statRow('Top lang',  topLang(repos),                  false)}
        </div>
      </div>`;
  }

  const wrap = document.createElement('div');
  wrap.style.cssText = `display:grid;grid-template-columns:1fr 60px 1fr;
    border:1px solid #e1e4e8;border-radius:10px;overflow:hidden;margin-bottom:1rem;`;
  wrap.innerHTML = `
    ${col(a.user, a.repos, b.user, b.repos)}
    <div style="display:flex;align-items:center;justify-content:center;
      background:#f6f8fa;border-left:1px solid #e1e4e8;
      border-right:1px solid #e1e4e8;font-size:12px;font-weight:600;color:#57606a;">VS</div>
    ${col(b.user, b.repos, a.user, a.repos)}
  `;
  app.appendChild(wrap);
}

// ── 16. Recently Searched ─────────────────
const MAX_RECENT = 5;

function saveRecent(username, avatarUrl) {
  let recents = getRecents().filter(r => r.username !== username);
  recents.unshift({ username, avatarUrl });
  recents = recents.slice(0, MAX_RECENT);
  localStorage.setItem('gh_recents', JSON.stringify(recents));
  renderRecents();
}

function getRecents() {
  try { return JSON.parse(localStorage.getItem('gh_recents')) || []; }
  catch { return []; }
}

function renderRecents() {
  const recents = getRecents();
  let container = document.getElementById('recents-container');

  if (!container) {
    const hero    = document.querySelector('.hero');
    const wrapper = document.createElement('div');
    wrapper.id = 'recents-wrapper';
    wrapper.style.cssText = 'width:100%;max-width:480px;margin-top:1rem;';
    wrapper.innerHTML = `
      <div style="font-size:0.78rem;color:#57606a;margin-bottom:6px;">Recently searched</div>
      <div id="recents-container" style="display:flex;gap:8px;flex-wrap:wrap;"></div>
    `;
    hero.appendChild(wrapper);
    container = document.getElementById('recents-container');
  }

  if (recents.length === 0) {
    const wrapper = document.getElementById('recents-wrapper');
    if (wrapper) wrapper.remove();
    return;
  }

  container.innerHTML = recents.map(r => `
    <div class="recent-chip" data-username="${r.username}">
      <img src="${r.avatarUrl}" alt="${r.username}"
        style="width:18px;height:18px;border-radius:50%;" />
      <span>${r.username}</span>
      <span class="recent-x" data-username="${r.username}">×</span>
    </div>`).join('');

  container.querySelectorAll('.recent-chip').forEach(chip => {
    chip.addEventListener('click', (e) => {
      if (e.target.classList.contains('recent-x')) return;
      input.value = chip.dataset.username;
      handleSearch();
    });
  });

  container.querySelectorAll('.recent-x').forEach(btn => {
    btn.addEventListener('click', () => {
      const recents = getRecents().filter(r => r.username !== btn.dataset.username);
      localStorage.setItem('gh_recents', JSON.stringify(recents));
      renderRecents();
    });
  });
}

// ── 17. Helpers ───────────────────────────
function showLoading() {
  app.innerHTML = `
    <div class="state-msg">
      <span class="state-icon">⏳</span> Fetching profile...
    </div>`;
}

function showError(message) {
  app.innerHTML = `
    <div class="state-msg error">
      <span class="state-icon">⚠️</span> ${message}
    </div>`;
}

function showMessage(msg) {
  app.innerHTML = `<div class="state-msg">${msg}</div>`;
}

function formatNumber(num) {
  if (num >= 1000) return (num / 1000).toFixed(1) + 'k';
  return num;
}

function formatDate(dateStr) {
  const diff = Math.floor((new Date() - new Date(dateStr)) / 86400000);
  if (diff === 0) return 'today';
  if (diff === 1) return 'yesterday';
  if (diff < 30)  return `${diff} days ago`;
  if (diff < 365) return `${Math.floor(diff / 30)} months ago`;
  return `${Math.floor(diff / 365)} years ago`;
}

// ── 18. Init ──────────────────────────────
renderRecents();