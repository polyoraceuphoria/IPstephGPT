import { useState } from 'react';
import {
  Button, DescriptionList, EmptyState, Note, PageHeader, Panel, Pill, Select,
} from './kinetic-enterprise';
import { downloadText } from './workspace.js';

const directories = [
  {
    market: 'US', type: 'Litigation referral',
    title: 'State and local bar referrals',
    text: 'Choose the relevant state and ask for a lawyer who litigates patent cases in federal court.',
    url: 'https://www.americanbar.org/groups/legal_services/flh-home/flh-bar-directories-and-lawyer-finders/',
  },
  {
    market: 'US', type: 'Patent office practice',
    title: 'USPTO patent practitioner search',
    text: 'Look up registered US patent attorneys and agents for prosecution and patent office work.',
    url: 'https://oedci.uspto.gov/OEDCI/practitionerSearchEntry',
  },
  {
    market: 'UK', type: 'Patent advice',
    title: 'Chartered Institute of Patent Attorneys',
    text: 'Find UK intellectual property firms and ask about their experience in your technical field.',
    url: 'https://www.cipa.org.uk/find-a-patent-attorney/',
  },
  {
    market: 'EU', type: 'European patent practice',
    title: 'European Patent Office representative search',
    text: 'Find professional representatives authorized to act before the European Patent Office. Verify separate court credentials for litigation.',
    url: 'https://www.epo.org/en/applying/representatives',
  },
  {
    market: 'KR', type: 'Litigation counsel',
    title: 'Korean Bar Association lawyer search',
    text: 'Look up Korean lawyers and confirm experience with patent disputes and licensing.',
    url: 'https://koreanbar.or.kr/pages/search/search1.asp',
  },
  {
    market: 'KR', type: 'Patent office practice',
    title: 'Korea Patent Attorneys Association',
    text: 'Find registered Korean patent attorneys for patent office work and technical advice.',
    url: 'https://www.kpaa.or.kr/en/registration.do',
  },
  {
    market: 'IN', type: 'Patent office practice',
    title: 'Intellectual Property India agent register',
    text: 'Check registered patent agents for patent office work. Confirm separate court qualifications for litigation.',
    url: 'https://iprsearch.ipindia.gov.in/AgentRegister',
  },
];

export default function Counsel({ prepared, onCases }) {
  const [market, setMarket] = useState('all');
  const [message, setMessage] = useState('');
  const visible = directories.filter((entry) => market === 'all' || entry.market === market);

  async function copyInquiry() {
    const inquiry = [
      'Hello,',
      '',
      'I’m looking for an initial consultation on a patent matter. Do you handle patent claim analysis and licensing or disputes in the relevant jurisdiction?',
      '',
      'Please let me know how you handle conflict checks and secure intake, along with availability and consultation fees.',
      '',
      'Thank you.',
    ].join('\n');
    try {
      await navigator.clipboard.writeText(inquiry);
      setMessage('Inquiry copied.');
    } catch {
      downloadText('patent-counsel-inquiry.md', inquiry);
      setMessage('Inquiry downloaded.');
    }
  }

  return <>
    <div className="page-actions">
      <PageHeader title="Counsel" lead="Find patent counsel and prepare a sourced case packet for review." />
      {prepared?.reviewPacket && <Button variant="primary" onClick={() => downloadText('ip-steph-gpt-counsel-packet.md', prepared.reviewPacket)}>Download case packet</Button>}
    </div>
    <Panel title="Case handoff">
      {prepared ? <>
        <DescriptionList items={[
          { term: 'Case', detail: prepared.title },
          { term: 'Patent', detail: prepared.patentNumber || 'To be confirmed' },
          { term: 'Jurisdiction', detail: prepared.jurisdiction || 'To be confirmed' },
          { term: 'Packet', detail: <Pill intent="ok">Ready to download</Pill> },
        ]} />
        <p className="fine-print">The packet includes the case facts, supporting evidence, and open questions. Ask for secure intake instructions before sharing it.</p>
      </> : <EmptyState title="Choose a case for review" action={<Button onClick={onCases}>Open cases</Button>}>Prepare a counsel handoff from the case menu.</EmptyState>}
    </Panel>
    <Panel title="Attorney directories">
      <div className="between">
        <Select label="Jurisdiction" value={market} onChange={(event) => setMarket(event.target.value)} options={[
          { value: 'all', label: 'All listed directories' }, { value: 'US', label: 'United States' },
          { value: 'UK', label: 'United Kingdom' }, { value: 'EU', label: 'European Patent Office' },
          { value: 'KR', label: 'South Korea' }, { value: 'IN', label: 'India' },
        ]} />
        <Button onClick={copyInquiry}>Copy inquiry</Button>
      </div>
      {message && <Note intent="info" onDismiss={() => setMessage('')}>{message}</Note>}
      <div className="source-list">
        {visible.map((entry) => <div className="source-row" key={entry.title}>
          <div><strong>{entry.title}</strong><p>{entry.text}</p></div>
          <Pill intent="neutral">{entry.type}</Pill>
          <a className="record-link" href={entry.url} target="_blank" rel="noreferrer">Open directory</a>
        </div>)}
      </div>
    </Panel>
  </>;
}
