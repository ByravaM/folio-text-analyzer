import '@fontsource/dm-sans/latin-400.css';
import '@fontsource/dm-sans/latin-600.css';
import '@fontsource/dm-serif-text/latin-400.css';
import './style.css';

export const metadata = { title: 'Folio · Text Analyzer', description: 'Read ten passages together and find their shared themes.' };

export default function Layout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
