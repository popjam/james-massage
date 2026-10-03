import { useState } from 'react';
import { BookOpen, ChevronDown, ExternalLink, Play, Search, Sparkles } from 'lucide-react';
import { Figure } from './BodyMap';
import { sequences } from './learnSequences';
import { media } from './learnMedia';
import { motionReferences, regionalReferences, type MotionReference } from './learnReferences';
import './learn.css';
const regions: Record<string, [number,number,number,number][]> = {
 hamstrings:[[49,177,8,25],[78,177,8,25]], calf:[[51,234,7,23],[78,234,7,23]], shin:[[49,238,5,26],[81,238,5,26]], quads:[[48,176,10,24],[80,176,10,24]], itb:[[38,174,4,25],[90,174,4,25]], adductors:[[57,173,5,23],[72,173,5,23]], 'upper-back':[[65,88,23,30]], glutes:[[51,142,12,13],[79,142,12,13]], 'lower-back':[[65,115,18,16]], 'posterior-shoulder':[[44,72,12,13],[85,72,12,13]], chest:[[50,77,13,12],[79,77,13,12]], neck:[[65,49,10,9]],
};
function RegionPicture({ region }: {region:string}) {
 const back = ['hamstrings','calf','upper-back','glutes','lower-back','posterior-shoulder','neck'].includes(region);
 return <div className="region-picture"><svg viewBox="0 0 140 305" role="img" aria-label={`${back ? 'Back' : 'Front'} body outline highlighting the general treatment region`}><Figure back={back}/><g fill="#a583cd" opacity=".65">{regions[region].map(([cx,cy,rx,ry],i)=><ellipse key={i} cx={cx} cy={cy} rx={rx} ry={ry}/>)}</g></svg></div>;
}
function MediaCard({id}:{id:string}) {
 const item=media[id];
 const [loaded,setLoaded]=useState(false);
 return <article className="learn-video-card">
  <div className="learn-video-caption"><strong>{item.title}</strong><small>By {item.author}</small></div>
  <>
   {loaded ? <div className="learn-player"><iframe src={item.embed} title={item.title} allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /></div> : <button className="learn-load-video" onClick={()=>setLoaded(true)} aria-label={`Watch here: ${item.title}`}><span className="media-play"><Play size={24}/></span><span>Watch here</span><small>Load video player</small></button>}
   {loaded && <button className="learn-close-video" onClick={()=>setLoaded(false)}>Close video</button>}
  </>
  {item.note && <p className="media-note">{item.note}</p>}
  <a className="learn-video-source" href={item.url} target="_blank" rel="noopener noreferrer">Source / open if playback fails <ExternalLink size={12}/></a>
 </article>;
}
function MediaLinks({ids}:{ids:string[]}) {
 return <div className="learn-media">{ids.map(id=><MediaCard id={id} key={id}/>)}</div>;
}
function ReferenceCard({item}:{item:MotionReference}) {
 return <article className="motion-reference"><h5>{item.title}</h5><p className="motion-setup">{item.setup}</p><dl><div className="motion-ideal"><dt>Ideal / reference</dt><dd>{item.ideal}</dd></div><div className="motion-hypo"><dt>Hypomobile / restricted</dt><dd>{item.hypo}</dd></div><div className="motion-hyper"><dt>Hypermobile / increased</dt><dd>{item.hyper}</dd></div></dl><a href={item.source} target="_blank" rel="noopener noreferrer" className="learn-video-source">Reference: {item.sourceName} <ExternalLink size={12}/></a></article>;
}
function MotionReferences({ids,region}:{ids:string[];region:string}) {
 const regional = ['hamstrings','quads','itb','adductors','glutes'].includes(region) ? regionalReferences.hip : ['calf','shin'].includes(region) ? regionalReferences.ankle : undefined;
 return <details className="motion-reference-panel"><summary>Ideal movement & flexibility references <ChevronDown size={18}/></summary><div className="motion-reference-content"><p className="motion-intro">“Ideal” means a study or teaching reference, not a target to force. Age, position, active versus passive testing and symptoms change interpretation. Below/above an average does not automatically mean hypo/hypermobility. Where a validated cutoff is unavailable, the guide says so.</p>{ids.map(id=><ReferenceCard key={id} item={motionReferences[id]}/>)}{regional && <ReferenceCard item={regional}/>}<p className="motion-footnote">Hypermobility needs a separate assessment. Knee hyperextension over 10° is one Beighton criterion, not a diagnosis on its own. <a href="https://www.ehlers-danlos.com/assessing-joint-hypermobility/" target="_blank" rel="noopener noreferrer">Beighton guidance</a>.</p></div></details>;
}
export default function Learn() {
 const [query,setQuery]=useState('');
 const shown=sequences.filter(s=>[s.title,...s.muscles,s.assessment].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
 return <main className="learn-main">
  <header className="learn-intro"><span className="learn-flower"><BookOpen size={29} strokeWidth={1.4}/><Sparkles size={18}/></span><p className="eyebrow">A LITTLE SPACE TO LEARN</p><h1>Learn, one sequence at a time.</h1><p>Your massage study companion. Explore the muscles, revisit an assessment and follow each sequence at your own pace.</p></header>
  <div className="learn-tools"><label className="learn-search"><Search size={19}/><input type="search" aria-label="Search sequences or muscles" placeholder="Find a sequence or muscle…" value={query} onChange={e=>setQuery(e.target.value)}/></label><span aria-live="polite">{shown.length} of 12 sequences</span></div>
  <details className="learn-glossary"><summary>Course shorthand & how to use this guide <ChevronDown size={17}/></summary><p>Adapted from the supplied course sequence summaries (30.1–30.12). These are study notes for taught, supervised practice. Demonstrations are credited to their creators and may show a different variation; follow your course’s practical instructions.</p><dl>{Object.entries({'BL':'Broad long','BCF':'Broad cross fibres','DL':'Deep long','DC / DCF':'Deep cross fibres','PR':'Press release','TP / TPT / MTT':'Trigger point therapy (course terminology confirmed by James)','CFF / TF':'Cross-fibre friction / transverse friction','PNF':'Proprioceptive neuromuscular facilitation','IR / ER':'Internal / external rotation','ABd / ADd':'Abduction / adduction','Lx / Tx':'Lumbar / thoracic','ASIS / AIIS':'Anterior superior / inferior iliac spine'}).map(([term,meaning])=><div key={term}><dt>{term}</dt><dd>{meaning}</dd></div>)}</dl><p>Body thumbnails show the general region, not precise muscle boundaries or trigger-point locations. Videos load from their creators’ platforms when you select “Watch here”. Every demonstration has an in-page player; source links are retained for attribution and playback problems.</p></details>
  <div className="sequence-list">{shown.map(s=><details className="sequence-card" key={s.id} id={`sequence-${s.id}`}>
   <summary><RegionPicture region={s.region}/><span className="sequence-heading"><span className="sequence-number">SEQUENCE {s.number}</span><h2>{s.title}</h2><span className="sequence-muscles">{s.muscles.join(' · ')}</span><span className="sequence-count">{s.steps.length} steps · assessment & stretches</span></span><ChevronDown className="sequence-chevron" size={23}/></summary>
   <div className="sequence-content">
    <div className="learn-preflight"><strong>Before you begin</strong><p>Confirm the presentation, history, consent and treatment plan. Briefly observe posterior and lateral views, compare sides, and palpate for tightness, resistance and pain.</p><p><strong>Position:</strong> {s.position}</p></div>
    <section><h3>01 <span>Local assessment</span></h3><p>{s.assessment}</p><p className="learn-secondary">{s.movement}</p><MediaLinks ids={s.assessments}/><MotionReferences ids={s.assessments} region={s.region}/></section>
    <section><h3>02 <span>Treatment sequence</span></h3>{s.caution && <p className="learn-caution">{s.caution}</p>}<ol className="treatment-steps">{s.steps.map((step,i)=><li key={i}>{step.group && step.group !== s.steps[i-1]?.group && <div className="learn-step-group">{step.group}</div>}<div className="learn-step-body"><span className="learn-step-number">{i+1}</span><div><h4>{step.technique}</h4>{step.contact && <span className="learn-step-contact">{step.contact}</span>}<p>{step.instruction}</p></div></div></li>)}</ol></section>
    <section><h3>03 <span>Stretch demonstrations</span></h3><p className="learn-secondary">Use alongside the stretch instructions in the sequence. Variations are labelled below.</p><MediaLinks ids={s.stretches}/></section>
    <p className="learn-source">Course reference {s.number} · Steps numbered consecutively for this guide. External demonstrations are supplementary resources, not course endorsements.</p>
   </div>
  </details>)}</div>
  {!shown.length && <p className="learn-empty">No matching sequences. Try a region such as “shoulder” or a muscle such as “soleus”.</p>}
  <p className="learn-ending">A little practice. A little more understanding.</p>
 </main>;
}
