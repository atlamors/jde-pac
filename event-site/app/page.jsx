import { getPublicContent } from '../lib/public-content.mjs';
import CommunityHome from '../components/community-home';

export const metadata = { title: 'JDE PAC · Our school community' };

export default function Home() {
  return <CommunityHome data={getPublicContent().homepage} />;
}
