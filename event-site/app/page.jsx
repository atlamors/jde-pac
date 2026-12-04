import { getPublicContent } from '../lib/public-content.mjs';
import CommunityHome from '../components/community-home';
import ContentUnavailable from '../components/content-unavailable';

export const dynamic='force-dynamic';

export const metadata = { title: 'JDE PAC · Our school community' };

export default async function Home() {
  let content;try{content=await getPublicContent();}catch{return <ContentUnavailable/>;}
  return <CommunityHome data={content.homepage} />;
}
