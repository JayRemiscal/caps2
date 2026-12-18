import {
  getDefaultOfficials,
  type CandidacyOfficialsConfig,
} from '../services/candidacyOfficialsService';

export interface PrintableStudentInfo {
  fullName: string;
  age?: string | number | null;
  lrn?: string | null;
  homeAddress?: string | null;
  contactNumber?: string | null;
}

export interface PrintableApplicationInfo {
  positionApplying: string;
  partyAffiliation?: string | null;
  platformStatement?: string | null;
  reasonForJoining?: string | null;
}

export interface PrintableRecommendation {
  teacherName?: string;
  remarks?: string;
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildCandidacyApplicationHTML(params: {
  student: PrintableStudentInfo;
  application: PrintableApplicationInfo;
  recommendations?: PrintableRecommendation[];
  logoUrl: string;
  officials?: CandidacyOfficialsConfig;
}): string {
  const { student, application, recommendations = [], logoUrl } = params;
  const officials = params.officials ?? getDefaultOfficials();

  const registrarBoxesHtml = officials.registrars
    .map(
      (reg) => `
          <div class="remarks-box">
            <div class="remarks-left"></div>
            <div class="remarks-right">
              <span class="sig-name">${escapeHtml(reg.name)}</span>
              <span>${escapeHtml(reg.title)}</span>
            </div>
          </div>`
    )
    .join('');

  const certificationSignatoriesHtml = officials.certificationSignatories
    .map(
      (sig) => `
          <div>
            <div class="sig-name">${escapeHtml(sig.name)}</div>
            <div>${escapeHtml(sig.title)}</div>
          </div>`
    )
    .join('');

  const sponsorBlocksHtml = officials.sponsors
    .map(
      (sp) => `
        <div class="sponsor-block">
          <div class="sig-name">${escapeHtml(sp.name)}</div>
          <div>${escapeHtml(sp.role)}</div>
          <div>${escapeHtml(sp.department)}</div>
        </div>`
    )
    .join('');

  const comelecSignatoriesHtml = officials.comelecSignatories
    .map(
      (com) => `
        <div>
          <div class="sig-name">${escapeHtml(com.name)}</div>
          <div>${escapeHtml(com.title)}</div>
        </div>`
    )
    .join('');

  const recommendationRowsHtml = [0, 1, 2]
    .map((idx) => {
      const rec = recommendations[idx];
      return `<tr><td style="height:40px; text-align:left; padding-left:10px;">${idx + 1}. ${escapeHtml(rec?.teacherName || '')}</td><td style="text-align:left;">${escapeHtml(rec?.remarks || '')}</td><td style="text-align:center; font-style:italic;">${rec ? 'e-signed' : ''}</td></tr>`;
    })
    .join('\n        ');

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>Candidacy Application - ${escapeHtml(student.fullName)}</title>
      <style>
        @page { size: A4; margin: 0.5in 0.6in; }
        body { font-family: 'Times New Roman', Times, serif; font-size: 11pt; color: black; background: white; margin: 0; padding: 0; }
        * { box-sizing: border-box; }
        .page-break { page-break-after: always; }
        
        /* Header */
        .header { text-align: center; position: relative; margin-bottom: 20px; padding-top: 10px; }
        .school-logo { position: absolute; left: 10px; top: -10px; width: 1.2in; height: 1.2in; object-fit: contain; }
        .id-box { position: absolute; right: 0; top: 0; width: 1.5in; height: 1.5in; border: 1px solid black; display: flex; align-items: center; justify-content: center; font-size: 10pt; }
        .header p { margin: 2px 0; }
        .school-name { font-size: 14pt; font-weight: bold; }
        .motto { font-style: italic; font-size: 10pt; }
        .form-title { font-size: 12pt; font-weight: bold; margin-top: 20px; }
        
        /* Data Tables */
        .data-table { width: 100%; border-collapse: collapse; margin-bottom: 15px; }
        .data-table td { border: 1px solid black; padding: 4px 6px; }
        
        /* Declarations */
        .declarations { font-size: 10pt; margin-top: 10px; }
        .declarations ol { list-style-type: lower-alpha; margin-top: 5px; margin-bottom: 15px; padding-left: 40px; }
        .declarations li { margin-bottom: 2px; }
        
        .date-line { margin-top: 15px; font-size: 10pt; }
        .underline { border-bottom: 1px solid black; display: inline-block; min-width: 80px; }
        
        /* Questions */
        .question { margin-top: 20px; font-size: 10pt; }
        .answer-lines { margin-top: 5px; }
        .line { border-bottom: 1px solid black; height: 20px; width: 100%; margin-bottom: 5px; }
        .platform-text { font-family: inherit; font-size: 10pt; color: #111; margin: 5px 0 10px 20px; white-space: pre-wrap; font-style: italic; }
        
        /* Applicant Signature */
        .applicant-sign { margin-top: 40px; text-align: center; }
        .sign-line { border-top: 1px solid black; width: 300px; margin: 0 auto; padding-top: 2px; font-size: 9pt; }
        
        /* Certification */
        .certification { margin-top: 30px; text-align: center; border-top: 3px solid black; padding-top: 15px; }
        .cert-title { font-weight: bold; font-size: 14pt; letter-spacing: 2px; margin-bottom: 10px; }
        .cert-text { font-size: 10pt; margin-bottom: 15px; }
        
        .remarks-container { text-align: left; font-size: 10pt; margin-bottom: 15px; }
        .remarks-box { border: 1px solid black; width: 100%; height: 40px; margin-top: 5px; display: flex; }
        .remarks-left { width: 70%; border-right: 1px solid black; }
        .remarks-right { width: 30%; text-align: center; font-size: 9pt; padding-top: 5px; display: flex; flex-direction: column; justify-content: center; }
        .sig-name { font-weight: bold; text-decoration: underline; }
        
        .cert-footer-text { font-size: 9pt; margin: 20px 0; text-align: center; }
        
        .three-signs { display: flex; justify-content: space-between; margin-top: 40px; text-align: center; font-size: 9pt; gap: 12px; }
        .three-signs > div { flex: 1; }
        
        /* Page 2 - Recommendations */
        .reco-title { font-weight: bold; font-size: 14pt; text-align: center; letter-spacing: 2px; margin-top: 20px; margin-bottom: 15px; }
        .reco-desc { font-size: 10pt; text-align: center; margin-bottom: 15px; }
        
        .reco-table { width: 100%; border-collapse: collapse; margin-bottom: 15px; }
        .reco-table th, .reco-table td { border: 1px solid black; padding: 10px 5px; text-align: center; font-size: 10pt; }
        .reco-table th { padding: 5px; }
        
        .notes { font-size: 9pt; margin-top: 10px; }
        .notes ol { padding-left: 30px; margin-top: 5px; }
        .notes li { margin-bottom: 3px; }
        
        .noted-by { margin-top: 30px; font-size: 10pt; }
        .sponsor-head { text-align: center; margin-top: 30px; font-size: 9pt; }
        
        .sponsors-grid { display: flex; flex-wrap: wrap; justify-content: space-between; margin-top: 30px; text-align: center; font-size: 9pt; }
        .sponsor-block { width: 23%; margin-bottom: 30px; }
        
        .approved-by { margin-top: 20px; font-size: 10pt; }
        .two-signs { display: flex; justify-content: space-around; margin-top: 40px; text-align: center; font-size: 9pt; gap: 16px; }
        
        .bottom-notes { font-size: 9pt; margin-top: 40px; }
        .bottom-notes ul { padding-left: 20px; margin-top: 5px; }
        
        @media print { body { padding: 0; } }
      </style>
    </head>
    <body>
      <!-- PAGE 1 -->
      <div class="header">
        <img src="${escapeHtml(logoUrl)}" class="school-logo" alt="Logo" />
        <p>Republic of the Philippines</p>
        <p class="school-name">MINDANAO MISSION ACADEMY</p>
        <p class="motto">"The School that Offers Something Better"</p>
        <p>9024 Manticao, Misamis Oriental</p>
        
        <div class="id-box">2x2 ID Photo</div>
        
        <p class="form-title">CENTRAL STUDENT ASSEMBLY<br>APPLICATION FOR CANDIDACY</p>
      </div>

      <table class="data-table">
        <tr>
          <td colspan="2">Name: <span style="font-weight:bold;margin-left:5px;">${escapeHtml(student.fullName)}</span></td>
          <td style="width:20%;">Age: <span style="font-weight:bold;margin-left:5px;">${escapeHtml(student.age || '')}</span></td>
          <td style="width:30%;">LRN: <span style="font-weight:bold;margin-left:5px;">${escapeHtml(student.lrn || '')}</span></td>
        </tr>
        <tr>
          <td colspan="4">Present Address: <span style="font-weight:bold;margin-left:5px;">${escapeHtml(student.homeAddress || '')}</span></td>
        </tr>
        <tr>
          <td colspan="4">Home Address: <span style="font-weight:bold;margin-left:5px;">${escapeHtml(student.homeAddress || '')}</span></td>
        </tr>
        <tr>
          <td colspan="4">Contact Number: <span style="font-weight:bold;margin-left:5px;">${escapeHtml(student.contactNumber || '')}</span></td>
        </tr>
        <tr>
          <td colspan="4">Position Applying for: <span style="font-weight:bold;margin-left:5px;">${escapeHtml(application.positionApplying)}</span></td>
        </tr>
        <tr>
          <td colspan="4">Political Party Affiliation: <span style="font-weight:bold;margin-left:5px;">${escapeHtml(application.partyAffiliation || 'Independent')}</span></td>
        </tr>
      </table>

      <div class="declarations">
        <p>I further declare the following:</p>
        <ol>
          <li>I am a bona fide member of the Assembly;</li>
          <li>I am of good moral and academic standing;</li>
          <li>I have a conduct grade not lower than B-;</li>
          <li>I have a grade point average of at least 80% in each subject including Pathfinder and Work Education of the previous school year;</li>
          <li>For the President and the Vice-President for Religious Affairs: I am a baptized SDA member.</li>
          <li>For the President, Vice President for Religious Affairs and Vice President for Social Affairs: I am a senior high school student.</li>
          <li>I have been a student of MMA for at least one school year.</li>
        </ol>
      </div>

      <p class="date-line">Signed on this <span class="underline"></span> day of <span class="underline"></span>, 20<span class="underline" style="min-width:30px;"></span>, at Mindanao Mission Academy, Manticao, Misamis Oriental.</p>

      <div class="question">
        <p>1. I would like to be on the Central Student Assembly because:</p>
        <div class="platform-text">${escapeHtml(application.platformStatement || '')}</div>
        <div class="answer-lines">
          <div class="line"></div>
          <div class="line"></div>
          <div class="line"></div>
        </div>
      </div>

      <div class="question">
        <p>2. List three things you think the Central Student Assembly can do to help Mindanao Mission Academy and our community.</p>
        <div class="platform-text" style="white-space: pre-wrap;">${escapeHtml(application.reasonForJoining || '')}</div>
        <div class="answer-lines">
          <div class="line"></div>
          <div class="line"></div>
          <div class="line"></div>
        </div>
      </div>

      <div class="applicant-sign">
        <div style="font-weight:bold; font-size: 12pt; margin-bottom: 2px;">${escapeHtml(student.fullName)}</div>
        <div class="sign-line">Applicant's signature above printed name</div>
      </div>

      <div class="certification">
        <div class="cert-title">CERTIFICATION</div>
        <p class="cert-text">The applicant has a good moral character and is currently carrying the normal load prescribed by this institution.</p>
        
        <div class="remarks-container">
          Remarks:
          ${registrarBoxesHtml}
        </div>

        <p class="cert-footer-text">The applicant has not been found guilty of any disciplinary case or any act of moral turpitude, as defined in the Student Behavior Code.</p>

        <div class="three-signs">
          ${certificationSignatoriesHtml}
        </div>
      </div>

      <div class="page-break"></div>

      <!-- PAGE 2 -->
      <div class="reco-title">RECOMMENDATIONS</div>
      <p class="reco-desc">The faculty members have the option to use a separated sheet and place it in a sealed envelope addressed to ${escapeHtml(officials.recommendationsAddressee)}.</p>
      
      <table class="reco-table">
        <tr>
          <th style="width:30%;">Name of Teacher</th>
          <th style="width:50%;">Remarks/Recommendations</th>
          <th style="width:20%;">Signature</th>
        </tr>
        ${recommendationRowsHtml}
      </table>

      <div class="notes">
        <p>Note:</p>
        <ol>
          <li>At least three (3) teachers of the candidate must attest to his/her scholastic, character and leadership abilities.</li>
          <li>Failure on the part of any candidate for any position to comply with any of the requirements specified above shall be ground for his/her disqualification from running in the election.</li>
          <li>Misrepresentation of facts, or tampering with/falsifying official records will be a basis for disqualification as a candidate and he/she shall be subjected for disciplinary measures.</li>
          <li>After filing this application, no candidate (except independent) can change party affiliation before or during the election period.</li>
        </ol>
      </div>

      <div class="noted-by">Noted by:</div>
      <div class="sponsor-head">
        <div class="sig-name">${escapeHtml(officials.sponsorHead.name)}</div>
        <div>${escapeHtml(officials.sponsorHead.role)}</div>
        <div>${escapeHtml(officials.sponsorHead.department)}</div>
      </div>

      <div class="sponsors-grid">
        ${sponsorBlocksHtml}
      </div>

      <div class="approved-by">Approved by:</div>
      <div class="two-signs">
        ${comelecSignatoriesHtml}
      </div>

      <div class="bottom-notes">
        <p>Note:</p>
        <ul>
          <li>June 23, 2025 (Monday) at exactly 12:00 noon --- deadline of the submission of this application form. Submit this form to any CeSA Sponsors.</li>
          <li>June 23, 2025 (Monday) at 5:00 pm --- meeting of all potential candidates who submitted their application for candidacy (venue -- to be announced)</li>
        </ul>
      </div>

    </body>
    </html>
  `;
}

export function openCandidacyPrintWindow(htmlContent: string): void {
  const printWindow = window.open('', '_blank', 'width=900,height=750');
  if (printWindow) {
    printWindow.document.write(htmlContent);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
    }, 500);
  }
}
