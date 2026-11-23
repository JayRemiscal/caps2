/**
 * reportGenerator.ts
 * Generates printable HTML election result reports.
 * Kept in a plain .ts file (not .vue) so the Vue SFC parser
 * never misinterprets the raw HTML tags in the template strings.
 */

interface ReportCandidate {
  id: string;
  name: string;
  photo: string;
  votes: number;
  percentage: number;
  isWinner: boolean;
  isUnopposed: boolean;
  percentageOfTotalPopulation?: string;
  partyName?: string;
}

interface ReportResult {
  position: string;
  candidates: ReportCandidate[];
}

export function generateReportHTML(
  title: string,
  date: string,
  academicYear: string,
  totalV: number,
  notVoted: number,
  turnout: string,
  electionResults: ReportResult[]
): string {
  const winners = electionResults.flatMap(r =>
    r.candidates.filter(c => c.isWinner).map(c => ({ ...c, position: r.position }))
  );

  const positionRows = electionResults.map(r => {
    const sorted = [...r.candidates].sort((a, b) => (a.isWinner === b.isWinner ? b.votes - a.votes : a.isWinner ? -1 : 1));
    const rows = sorted.map((c, i) => [
      '<tr style="background:' + (c.isWinner ? '#e8f5e8' : i % 2 === 0 ? '#f9f9f9' : '#fff') + '">',
      '  <td style="padding:8px 12px;border-bottom:1px solid #ddd;text-align:center;font-weight:bold">' + (i + 1) + '</td>',
      '  <td style="padding:8px 12px;border-bottom:1px solid #ddd;font-weight:' + (c.isWinner ? 'bold' : 'normal') + '">' + c.name + '</td>',
      '  <td style="padding:8px 12px;border-bottom:1px solid #ddd;text-align:center">' + c.votes + '</td>',
      '  <td style="padding:8px 12px;border-bottom:1px solid #ddd;text-align:center">' + c.percentage + '%</td>',
      '  <td style="padding:8px 12px;border-bottom:1px solid #ddd;text-align:center;font-weight:bold;color:' + (c.isWinner ? '#1a7a1a' : '#666') + '">' + (c.isWinner ? '&#10003; Winner' : 'Lost') + '</td>',
      '</tr>',
    ].join('\n')).join('\n');

    return [
      '<div style="margin-bottom:28px">',
      '  <h3 style="color:#003399;border-left:4px solid #FFCC33;padding-left:12px;margin-bottom:12px">' + r.position + '</h3>',
      '  <table style="width:100%;border-collapse:collapse;font-size:13px">',
      '    <thead>',
      '      <tr style="background:#003399;color:#fff">',
      '        <th style="padding:10px 12px;text-align:center">Rank</th>',
      '        <th style="padding:10px 12px;text-align:left">Candidate</th>',
      '        <th style="padding:10px 12px;text-align:center">Votes</th>',
      '        <th style="padding:10px 12px;text-align:center">Percentage</th>',
      '        <th style="padding:10px 12px;text-align:center">Result</th>',
      '      </tr>',
      '    </thead>',
      '    <tbody>' + rows + '</tbody>',
      '  </table>',
      '</div>',
    ].join('\n');
  }).join('\n');

  const winnerCards = winners.map(w => [
    '<div style="display:flex;flex-direction:column;width:240px;padding:20px;background:#f0f8ff;border:2px solid #66ccff;border-radius:12px;text-align:center;box-shadow:0 4px 6px rgba(0,0,0,0.05)">',
    '  <div style="width:56px;height:56px;background:#003399;border-radius:50%;margin:0 auto 12px;display:flex;align-items:center;justify-content:center;color:#FFCC33;font-size:24px">&#9733;</div>',
    '  <p style="font-weight:bold;color:#003399;margin:0 0 4px;font-size:15px;line-height:1.3">' + w.name + '</p>',
    w.partyName ? '  <p style="color:#666;font-size:11px;margin:0 0 6px;text-transform:uppercase;letter-spacing:0.5px">' + w.partyName + '</p>' : '',
    '  <p style="color:#555;font-size:13px;margin:0 0 auto;line-height:1.4">' + w.position + '</p>',
    '  <div style="background:#e8f5e8;color:#1a7a1a;font-weight:bold;font-size:14px;margin:16px 0 0 0;padding:8px;border-radius:8px">' + w.votes + ' votes (' + w.percentage + '%)</div>',
    '</div>',
  ].filter(Boolean).join('\n')).join('\n');

  const statsGridData = [
    {
      label: 'Total Votes',
      val: String(totalV),
      icon: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#bfdbfe" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M22 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>'
    },
    {
      label: 'Not Voted',
      val: String(notVoted),
      icon: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#cbd5e1" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><line x1="17" y1="8" x2="22" y2="13"></line><line x1="22" y1="8" x2="17" y2="13"></line></svg>'
    },
    {
      label: 'Turnout Rate',
      val: turnout,
      icon: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fde047" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="7"></circle><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"></polyline></svg>'
    }
  ];

  const statsGrid = statsGridData.map(({ label, val, icon }) => [
    '<div style="background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.2);border-radius:12px;padding:24px;flex:1;box-shadow: 0 4px 6px rgba(0,0,0,0.05)">',
    '  <div style="display:flex;align-items:center;gap:12px;margin-bottom:8px">',
    '    ' + icon,
    '    <p style="font-size:14px;color:rgba(255,255,255,0.8);text-transform:uppercase;letter-spacing:1px;font-weight:600;margin:0">' + label + '</p>',
    '  </div>',
    '  <p style="font-size:30px;font-weight:900;color:#fff;margin:8px 0 0 0">' + val + '</p>',
    '</div>',
  ].join('\n')).join('\n');

  const lines: string[] = [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '  <meta charset="UTF-8">',
    '  <title>' + title + '</title>',
    '  <style>',
    '    * { margin: 0; padding: 0; box-sizing: border-box; }',
    "    body { font-family: 'Segoe UI', Arial, sans-serif; color: #222; background: #fff; }",
    '    @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }',
    '  </style>',
    '</head>',
    '<body style="padding:32px;max-width:900px;margin:0 auto">',

    '  <!-- Header & Stats -->',
    '  <div style="background:linear-gradient(135deg,#003399,#0044cc);color:#fff;padding:32px;border-radius:12px;margin-bottom:28px;">',
    '    <div style="display:flex;align-items:center;gap:12px;margin-bottom:20px">',
    '      <span style="font-size:28px">&#127942;</span>',
    '      <div>',
    '        <h1 style="font-size:24px;font-weight:900;letter-spacing:-0.5px;margin:0">' + title + '</h1>',
    '        <p style="color:#99ddff;font-size:14px;margin:4px 0 0 0">Mindanao Mission Academy &#8212; CeSA Official Election Report &middot; ' + academicYear + ' &middot; ' + date + '</p>',
    '      </div>',
    '    </div>',
    '    <div style="height:3px;background:linear-gradient(90deg,#FFCC33,transparent);border-radius:2px;margin-bottom:20px;"></div>',
    '    <div style="display:flex;gap:16px;">',
    statsGrid,
    '    </div>',
    '  </div>',

    '  <!-- Winners -->',
    '  <div style="margin-bottom:28px">',
    '    <h2 style="color:#003399;font-size:18px;font-weight:800;margin-bottom:16px;padding-bottom:8px;border-bottom:2px solid #FFCC33">&#127894; Elected Student Council Members</h2>',
    '    <div style="display:flex;flex-wrap:wrap;gap:20px;justify-content:center;">',
    winnerCards || '<p style="color:#666;text-align:center;width:100%;">No winners determined yet.</p>',
    '    </div>',
    '  </div>',

    '  <!-- Per-position breakdown -->',
    '  <div>',
    '    <h2 style="color:#003399;font-size:18px;font-weight:800;margin-bottom:20px;padding-bottom:8px;border-bottom:2px solid #FFCC33">&#128202; Detailed Results by Position</h2>',
    positionRows,
    '  </div>',

    '  <!-- Footer -->',
    '  <div style="margin-top:40px;padding-top:16px;border-top:1px solid #ddd;text-align:center;font-size:11px;color:#999">',
    '    <p>Official Election Report &#8212; Mindanao Mission Academy CeSA Election System</p>',
    '    <p style="margin-top:4px">Generated on ' + new Date().toLocaleString() + '</p>',
    '  </div>',

    // Print-on-load script — concatenated to avoid .vue parser treating it as a real script block
    '  ' + '<scr' + 'ipt>window.onload = () => { window.print(); }' + '</' + 'script>',
    '</body>',
    '</html>',
  ];

  return lines.join('\n');
}

/**
 * Opens a printable HTML report in a new tab using a Blob URL.
 * Falls back to a direct file download if the popup is blocked.
 */
export function openReportBlob(html: string, filename: string): void {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const newTab = window.open(url, '_blank');
  if (!newTab) {
    // Popup was blocked — trigger a direct download instead
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  // Revoke after a short delay so the tab/download has time to start
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
