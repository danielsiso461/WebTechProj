import { useRef, useState } from 'react';
import { classes } from '../shared.js';
import { chartGeometry, downloadAnalyticsChart } from '../services/analyticsService.js';

export default function AnalyticsChart({ chart }) {
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const svg = useRef(null);
  const { t, number, lang } = SWBOT.i18n;
  const cls = classes();
  const rtl = lang() === 'he' || lang() === 'ar';
  const geometry = chartGeometry(chart, rtl);
  const hasValues = chart.series.some((series) => series.values.some((value) => value > 0));

  async function download() {
    setExporting(true);
    setExportError('');
    try {
      await downloadAnalyticsChart(svg.current, chart, rtl);
    } catch (error) {
      console.error('Analytics chart export failed', error);
      setExportError(t('admin.activity.chartExportError'));
    } finally {
      setExporting(false);
    }
  }

  return <figure className={`analytics-chart ${cls.card}`} data-chart={chart.id}>
    <figcaption>
      <h2 className={cls.h2}>{chart.title}</h2>
      {chart.description && <p className={cls.muted}>{chart.description}</p>}
    </figcaption>
    {hasValues ? <>
      <ul className="analytics-legend">{chart.series.map((series, index) => <li key={series.label}>
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
          <rect width="12" height="12" rx="2" fill={series.color || ['#1d54ab', '#087b74', '#7053a1', '#a45613', '#ab3851'][index % 5]} />
        </svg>{series.label}
      </li>)}</ul>
      <svg ref={svg} className="analytics-plot" xmlns="http://www.w3.org/2000/svg"
        viewBox={`0 0 ${geometry.width} ${geometry.height}`} aria-hidden="true">
        <g fill="#183451" stroke="none" fontFamily="system-ui, sans-serif" fontSize="13">
          {geometry.axes.map((axis, index) => axis.kind === 'path'
            ? <path key={`axis-${index}`} fill="none" stroke="#d4e0ed" d={axis.d} />
            : <text key={`axis-${index}`} x={axis.x} y={axis.y} textAnchor={axis.anchor}
              direction={rtl ? 'rtl' : 'ltr'}>{axis.text}</text>)}
        </g>
        <g>{geometry.marks.map((mark, index) => {
          if (mark.kind === 'line') return <polyline key={`mark-${index}`} fill="none" stroke={mark.color}
            strokeWidth="2.5" strokeDasharray={mark.dashed ? '5 3' : undefined} points={mark.points} />;
          if (mark.kind === 'circle') return <circle key={`mark-${index}`} cx={mark.cx} cy={mark.cy}
            r={mark.radius} fill={mark.color} stroke="white" strokeWidth="1"><title>{mark.title}</title></circle>;
          return <rect key={`mark-${index}`} x={mark.x} y={mark.y} width={mark.width} height={mark.height}
            rx={mark.radius} fill={mark.color}><title>{mark.title}</title></rect>;
        })}</g>
      </svg>
      <details className="analytics-values">
        <summary>{t('admin.activity.chartValues')}</summary>
        <div className="analytics-table"><table aria-label={chart.title}>
          <thead><tr><th scope="col">{t('admin.metric')}</th>
            {chart.series.map((series) => <th key={series.label} scope="col">{series.label}</th>)}
            {chart.detail.length > 0 && <th scope="col">{t('admin.activity.chartDetails')}</th>}
          </tr></thead>
          <tbody>{chart.labels.map((label, row) => <tr key={`${label}-${row}`}>
            <th scope="row">{label}</th>
            {chart.series.map((series) => <td key={series.label}><bdi>{number(series.values[row])}</bdi></td>)}
            {chart.detail.length > 0 && <td>{chart.detail[row] || ''}</td>}
          </tr>)}</tbody>
        </table></div>
      </details>
      <button type="button" className={`analytics-save ${cls.btnGhost}`} disabled={exporting} onClick={download}>
        {t('admin.activity.downloadChart')}
      </button>
      {exportError && <span className="analytics-export-status block" role="status">{exportError}</span>}
    </> : <p className={`analytics-empty ${cls.muted}`}>{t('admin.activity.emptyChart')}</p>}
  </figure>;
}
