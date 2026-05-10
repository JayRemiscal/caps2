import { createApp } from 'vue';
import App from './App.vue';
import './index.css';

// Force sonner toast to always appear top-right.
// MutationObserver is needed because sonner injects its element dynamically
// via JavaScript, which runs after any linked stylesheets.
function forceToastPosition() {
  const apply = (el: HTMLElement) => {
    el.style.setProperty('top', '1rem', 'important');
    el.style.setProperty('right', '1rem', 'important');
    el.style.setProperty('bottom', 'auto', 'important');
    el.style.setProperty('left', 'auto', 'important');
  };

  // Apply to any already-existing toasters
  document.querySelectorAll<HTMLElement>('[data-sonner-toaster]').forEach(apply);

  // Watch for new ones being added to the DOM
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      mutation.addedNodes.forEach((node) => {
        if (node instanceof HTMLElement) {
          if (node.hasAttribute('data-sonner-toaster')) apply(node);
          node.querySelectorAll<HTMLElement>('[data-sonner-toaster]').forEach(apply);
        }
      });
    }
  });

  observer.observe(document.body, { childList: true, subtree: true });
}

const app = createApp(App);
app.mount('#root');

forceToastPosition();