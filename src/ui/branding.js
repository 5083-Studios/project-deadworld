// Single source of truth for the player-facing project name.
export const PROJECT_NAME = 'Project Deadworld';

export function applyProjectName(root) {
  root.title = PROJECT_NAME + ' · Planetary simulator';
  for(const element of root.querySelectorAll('[data-project-name]')) {
    element.textContent = PROJECT_NAME;
  }
}

applyProjectName(document);
