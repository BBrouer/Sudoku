import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import { AccountProvider } from './lib/account-context';
import { SettingsProvider } from './lib/settings-context';
import './index.css';

registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SettingsProvider>
      <AccountProvider>
        <App />
      </AccountProvider>
    </SettingsProvider>
  </StrictMode>,
);
