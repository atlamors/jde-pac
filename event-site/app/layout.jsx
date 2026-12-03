import './styles.css';
import './home.css';

export const metadata = {
  title: 'Event preview · JDE PAC',
  robots: { index: false, follow: false },
};

export default function Layout({ children }) {
  return <html lang="en-CA"><body>{children}</body></html>;
}
