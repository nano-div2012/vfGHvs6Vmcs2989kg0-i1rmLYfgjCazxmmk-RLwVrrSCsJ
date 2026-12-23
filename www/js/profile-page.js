const $ = (selector) => document.querySelector(selector);
const escapeHTML = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const api = (path) => fetch(`https://websim.com/api/v1/${path}`).then(async (response) => {
  if (!response.ok) throw new Error('Profile data is unavailable right now.');
  return response.json();
});

function setTab(name) {
  document.querySelectorAll('[data-section]').forEach((button) => {
    const selected = button.dataset.section === name;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-selected', String(selected));
  });
  $('#about-panel').hidden = name !== 'about';
  $('#creations-panel').hidden = name !== 'creations';
  const devicePanel = $('#device-panel');
  if (devicePanel) devicePanel.hidden = name !== 'device';
}

function formatDate(dateString) {
  if (!dateString) return '';
  const date = new Date(dateString);
  return Number.isNaN(date.getTime()) ? '' : `Joined ${date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}`;
}

function renderProjects(rows) {
  const grid = $('#project-grid');
  const projects = rows.map((row) => row?.project ? row : { project: row }).filter((row) => row.project?.id);
  $('#creation-count').textContent = String(projects.length);
  $('#project-empty').hidden = projects.length > 0;
  grid.innerHTML = projects.map(({ project, project_revision: revision, site }) => {
    const title = project.title || revision?.title || 'Untitled project';
    const description = String(project.description || revision?.description || 'Websim creation');
    const siteId = site?.id || revision?.site_id || project.site_id || project.id;
    const thumb = `https://images.websim.com/v1/site/${encodeURIComponent(siteId)}/600`;
    return `<a class="project-card" href="https://websim.com/p/${encodeURIComponent(project.id)}" target="_blank" rel="noreferrer">
      <img src="${thumb}" alt="" loading="lazy" onerror="this.src='images/Thumbnails/place_western.png'">
      <div class="project-card-copy"><h3>${escapeHTML(title)}</h3><p>${escapeHTML(description.slice(0, 64))}</p></div>
    </a>`;
  }).join('');
}

async function loadProfile() {
  const note = $('#profile-note');
  try {
    if (!window.websim?.getUser) throw new Error('Sign in to Websim to view your profile.');
    const viewer = await window.websim.getUser();
    if (!viewer || viewer.id === '1') throw new Error('Sign in to Websim to view your profile.');

    const userId = encodeURIComponent(viewer.id);
    const [profileBody, statsBody, projectsBody] = await Promise.all([
      api(`users/${userId}`),
      api(`users/${userId}/stats`).catch(() => ({ stats: {} })),
      api(`users/${userId}/projects?first=30`).catch(() => ({ projects: { data: [] } }))
    ]);
    const profile = profileBody.user || viewer;
    const stats = statsBody.stats || {};
    const username = profile.username || viewer.username;
    $('#profile-avatar').src = profile.avatar_url || `https://images.websim.com/avatar/${encodeURIComponent(username)}`;
    $('#profile-name').textContent = username;
    $('#profile-handle').textContent = `@${username}`;
    $('#websim-profile-link').href = `https://websim.com/@${encodeURIComponent(username)}`;
    $('#follower-count').textContent = Number(stats.follower_count || 0).toLocaleString();
    $('#following-count').textContent = Number(stats.following_count || 0).toLocaleString();
    $('#member-since').textContent = formatDate(profile.created_at);
    $('#profile-description').textContent = '';
    const projectData = projectsBody.projects?.data || [];
    $('#project-count').textContent = projectData.length.toLocaleString();
    renderProjects(projectData);
    document.title = `${username} - Profile`;
  } catch (error) {
    $('#profile-name').textContent = 'Your Profile';
    note.textContent = error.message || 'Could not load profile data.';
    $('#project-empty').hidden = false;
    $('#project-empty').textContent = 'Sign in to Websim to show your public games and creations.';
  }
}

document.querySelectorAll('[data-section]').forEach((button) => button.addEventListener('click', () => setTab(button.dataset.section)));
loadProfile();
