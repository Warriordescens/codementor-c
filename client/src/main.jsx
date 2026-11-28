import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AuthProvider } from './context/AuthContext';
import { ClassroomProvider } from './context/ClassroomContext';
import { PreferencesProvider } from './context/PreferencesContext';
import { SocketProvider } from './context/SocketContext';
import ErrorBoundary from './components/ui/ErrorBoundary';
import { readLocalPrefs } from './i18n';
import { applyTheme } from './theme';
import App from './App';
import './index.css';

// Aplica los colores guardados antes del primer render (evita un parpadeo con el tema por defecto)
applyTheme(readLocalPrefs());

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <AuthProvider>
        <PreferencesProvider>
          <SocketProvider>
            <ClassroomProvider>
              <App />
            </ClassroomProvider>
          </SocketProvider>
        </PreferencesProvider>
      </AuthProvider>
    </ErrorBoundary>
  </StrictMode>
);
