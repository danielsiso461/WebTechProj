export default function TimetableRules({ evidence }) {
  if (!evidence) return null;
  return <aside lang="he" dir="rtl">
    <a href="https://info.braude.ac.il/yedion/fireflyweb.aspx?prgname=Enter_Search" target="_blank" rel="noopener noreferrer">
      תנאים במערכת השעות · <bdi>{evidence.code} · {evidence.academicYear} · {evidence.retrievedAt.slice(0, 10)}</bdi>
    </a>
    {evidence.relationships.map(({ type, population, subject, alternative }, index) =>
      <p key={index}>{population} · {type} · {subject}{alternative && <> או {alternative}</>}</p>)}
  </aside>;
}
