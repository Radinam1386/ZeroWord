import { createRoot } from 'react-dom/client';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/newsreader';
import './ui/tokens.css';
import './ui/styles.css';
import { App } from './app/App';
import { ErrorBoundary } from './app/ErrorBoundary';

createRoot(document.getElementById('root')!).render(<ErrorBoundary><App/></ErrorBoundary>);
