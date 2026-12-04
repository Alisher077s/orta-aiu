import {PublicPortfolioPage} from '@/components/portfolio-panel';
export const dynamic='force-dynamic';
export default async function Page({params}:{params:Promise<{slug:string}>}){const {slug}=await params;return <PublicPortfolioPage slug={slug}/>}
