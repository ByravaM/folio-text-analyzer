import './style.css';

export const metadata = { title: 'Folio · Text Analyzer', description: 'Read ten passages together and find their shared themes.' };

export default function Layout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
