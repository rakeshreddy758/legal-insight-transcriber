import fs from 'node:fs';
import PDFDocument from 'pdfkit';
import type { CaseDetailPayload } from '../src/types';
import { formatDuration, formatFileSize, getSpeakerDisplayTitle } from '../src/utils/legalLogic';

export async function generateCasePdfReport(params: {
  payload: CaseDetailPayload;
  outputPath: string;
  generatedBy: string;
  includeTranscript?: boolean;
}): Promise<{ pageCount: number; sizeBytes: number }> {
  const { payload, outputPath, generatedBy, includeTranscript = true } = params;
  const {
    case: caseRec,
    audioFile,
    transcription,
    segments,
    speakers,
    entities,
    evidence,
    contradictions,
    insights,
    reviewNotes,
  } = payload;

  const speakerMap = new Map(speakers.map((s) => [s.speakerKey, s]));

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 54, bottom: 54, left: 50, right: 50 },
      bufferPages: true,
      info: {
        Title: `Legal Insight Report - ${caseRec.caseNumber}`,
        Author: 'Legal Insight Transcriber',
        Subject: caseRec.title,
      },
    });

    const stream = fs.createWriteStream(outputPath);
    doc.pipe(stream);

    const NAVY = '#0B1426';
    const BLUE = '#1E40AF';
    const SLATE = '#475569';
    const BODY = '#1E293B';
    const RULE = '#CBD5E1';
    const LIGHT_BG = '#F1F5F9';

    const ensureSpace = (needed: number) => {
      if (doc.y + needed > doc.page.height - 64) {
        doc.addPage();
      }
    };

    const drawSectionTitle = (num: string, title: string) => {
      ensureSpace(44);
      doc.moveDown(0.9);
      doc
        .font('Helvetica-Bold')
        .fontSize(12.5)
        .fillColor(NAVY)
        .text(`${num}. ${title}`);
      const y = doc.y + 3;
      doc
        .moveTo(50, y)
        .lineTo(doc.page.width - 50, y)
        .lineWidth(0.75)
        .strokeColor(BLUE)
        .stroke();
      doc.moveDown(0.6);
    };

    const drawKeyVal = (label: string, value: string) => {
      ensureSpace(18);
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor(SLATE).text(`${label}: `, { continued: true });
      doc.font('Helvetica').fontSize(9.5).fillColor(BODY).text(value || 'Not specified');
    };

    // --- Cover Header Banner ---
    doc.rect(0, 0, doc.page.width, 118).fill(NAVY);
    doc
      .font('Helvetica-Bold')
      .fontSize(9)
      .fillColor('#93C5FD')
      .text('LEGAL INSIGHT TRANSCRIBER  ·  STRUCTURED CASE ANALYSIS REPORT', 50, 32);
    doc
      .font('Helvetica-Bold')
      .fontSize(20)
      .fillColor('#FFFFFF')
      .text(caseRec.title, 50, 52, { width: doc.page.width - 100 });
    doc
      .font('Helvetica')
      .fontSize(9.5)
      .fillColor('#CBD5E1')
      .text(
        `Case ${caseRec.caseNumber}   ·   Generated ${new Date().toLocaleDateString('en-US', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        })}   ·   Prepared by ${generatedBy}${caseRec.isDemo ? '   ·   DEMO DATA' : ''}`,
        50,
        92
      );

    doc.y = 136;

    // 1. Case Information
    drawSectionTitle('1', 'Case Information');
    drawKeyVal('Case Number', caseRec.caseNumber);
    drawKeyVal('Case Title', caseRec.title);
    drawKeyVal('Court / Tribunal', caseRec.courtName || 'Not found in transcript.');
    drawKeyVal('Hearing Date', caseRec.hearingDate || 'Not specified');
    drawKeyVal('Analysis Status', caseRec.status);
    drawKeyVal('Data Classification', caseRec.isDemo ? 'Synthetic Demo Data (Fictional)' : 'Uploaded Audio Analysis');
    drawKeyVal('Description', caseRec.description || 'Not provided');

    // 2. Audio Information
    drawSectionTitle('2', 'Audio Information');
    if (audioFile) {
      drawKeyVal('Filename', audioFile.originalName);
      drawKeyVal('MIME Type', audioFile.mimeType);
      drawKeyVal('File Size', formatFileSize(audioFile.sizeBytes));
      drawKeyVal('Duration', formatDuration(audioFile.durationSeconds));
      drawKeyVal('Transcription Provider', transcription?.provider || 'Not yet transcribed');
      drawKeyVal('Language', transcription?.language || 'en-US');
      drawKeyVal('Word Count', transcription ? String(transcription.wordCount) : '0');
    } else {
      doc.font('Helvetica').fontSize(9.5).fillColor(SLATE).text('No audio file metadata recorded.');
    }

    // 3. Executive Summary
    drawSectionTitle('3', 'Executive Summary');
    doc
      .font('Helvetica')
      .fontSize(9.8)
      .fillColor(BODY)
      .text(insights?.executiveSummary || 'Not found in transcript.', { lineGap: 3 });

    // 4. Complete Transcript
    drawSectionTitle('4', 'Complete Timestamped Transcript');
    if (!includeTranscript) {
      doc.font('Helvetica-Oblique').fontSize(9).fillColor(SLATE).text('Full transcript omitted from this export.');
    } else if (segments.length === 0) {
      doc.font('Helvetica').fontSize(9.5).fillColor(SLATE).text('Not found in transcript.');
    } else {
      for (const seg of segments) {
        ensureSpace(46);
        const speakerLabel = getSpeakerDisplayTitle(speakerMap.get(seg.speakerKey), seg.speakerKey);
        doc
          .font('Helvetica-Bold')
          .fontSize(9)
          .fillColor(BLUE)
          .text(`${seg.timestamp}  -  ${speakerLabel}`, { continued: true });
        doc
          .font('Helvetica')
          .fontSize(8)
          .fillColor(SLATE)
          .text(`   [${seg.confidence} confidence]`);
        doc.font('Helvetica').fontSize(9.3).fillColor(BODY).text(seg.text, { indent: 8, lineGap: 2 });
        doc.moveDown(0.35);
      }
    }

    // 5. Speaker Analysis
    drawSectionTitle('5', 'Speaker Analysis');
    if (speakers.length === 0) {
      doc.font('Helvetica').fontSize(9.5).fillColor(SLATE).text('No speakers identified.');
    } else {
      for (const sp of speakers) {
        ensureSpace(34);
        const title = getSpeakerDisplayTitle(sp, sp.speakerKey);
        doc
          .font('Helvetica-Bold')
          .fontSize(9.5)
          .fillColor(NAVY)
          .text(`${title}  ·  ${sp.segmentCount} turns  ·  ${formatDuration(sp.totalDurationSeconds)}`);
        doc
          .font('Helvetica')
          .fontSize(8.8)
          .fillColor(SLATE)
          .text(
            `Verification: ${sp.manuallyVerified ? 'Manually verified' : 'Unverified (do not infer role from voice alone)'}${
              sp.notes ? `  ·  Note: ${sp.notes}` : ''
            }`,
            { indent: 8 }
          );
        doc.moveDown(0.3);
      }
    }

    // 6. Extracted Legal Entities
    drawSectionTitle('6', 'Extracted Legal Entities');
    if (entities.length === 0) {
      doc.font('Helvetica').fontSize(9.5).fillColor(SLATE).text('Not found in transcript.');
    } else {
      for (const ent of entities) {
        ensureSpace(44);
        doc
          .font('Helvetica-Bold')
          .fontSize(9.5)
          .fillColor(NAVY)
          .text(`[${ent.category}] ${ent.name}`, { continued: true });
        doc
          .font('Helvetica')
          .fontSize(8.3)
          .fillColor(SLATE)
          .text(`   ·  ${ent.timestamp}  ·  ${ent.confidence} confidence  ·  ${ent.reviewStatus}`);
        doc.font('Helvetica').fontSize(8.8).fillColor(BODY).text(ent.contextNote, { indent: 8 });
        doc.font('Helvetica-Oblique').fontSize(8.5).fillColor(SLATE).text(`Quote: "${ent.quote}"`, { indent: 8 });
        doc.moveDown(0.28);
      }
    }

    // 7. Evidence References
    drawSectionTitle('7', 'Evidence References');
    doc
      .font('Helvetica-Oblique')
      .fontSize(8.5)
      .fillColor(SLATE)
      .text(
        'Note: Listed items are references mentioned in the transcript. This system makes no claim regarding authenticity, admissibility, or legal proof.'
      );
    doc.moveDown(0.35);
    if (evidence.length === 0) {
      doc.font('Helvetica').fontSize(9.5).fillColor(SLATE).text('Not found in transcript.');
    } else {
      for (const ev of evidence) {
        ensureSpace(50);
        doc
          .font('Helvetica-Bold')
          .fontSize(9.5)
          .fillColor(NAVY)
          .text(`${ev.title} (${ev.category})`, { continued: true });
        doc
          .font('Helvetica')
          .fontSize(8.3)
          .fillColor(SLATE)
          .text(`   ·  ${ev.timestamp}  ·  Mentioned by ${ev.mentionedBy}  ·  ${ev.confidence} confidence`);
        doc.font('Helvetica').fontSize(8.8).fillColor(BODY).text(ev.description, { indent: 8 });
        doc.font('Helvetica-Oblique').fontSize(8.5).fillColor(SLATE).text(`Supporting text: "${ev.supportingText}"`, { indent: 8 });
        doc.moveDown(0.3);
      }
    }

    // 8. Potential Contradictions
    drawSectionTitle('8', 'Potential Contradictions & Inconsistencies');
    if (contradictions.length === 0) {
      doc.font('Helvetica').fontSize(9.5).fillColor(SLATE).text('No potential contradictions flagged in this transcript.');
    } else {
      for (const c of contradictions) {
        ensureSpace(88);
        doc
          .font('Helvetica-Bold')
          .fontSize(9.8)
          .fillColor(NAVY)
          .text(`${c.title}`);
        doc
          .font('Helvetica')
          .fontSize(8.3)
          .fillColor(BLUE)
          .text(`Classification: ${c.distinctionType}  ·  ${c.confidence} confidence  ·  Status: ${c.reviewStatus}`);
        doc
          .font('Helvetica')
          .fontSize(8.8)
          .fillColor(BODY)
          .text(`Statement 1 (${c.firstSpeaker}, ${c.firstTimestamp}): "${c.firstStatement}"`, { indent: 8 });
        doc
          .font('Helvetica')
          .fontSize(8.8)
          .fillColor(BODY)
          .text(`Statement 2 (${c.secondSpeaker}, ${c.secondTimestamp}): "${c.secondStatement}"`, { indent: 8 });
        doc
          .font('Helvetica')
          .fontSize(8.8)
          .fillColor(SLATE)
          .text(`Explanation: ${c.explanation}`, { indent: 8 });
        doc.moveDown(0.4);
      }
    }

    // 9. AI-Generated Legal Insights
    drawSectionTitle('9', 'AI-Generated Legal Insights');
    if (insights) {
      drawKeyVal('Case Overview', insights.caseOverview);
      doc.moveDown(0.3);
      doc.font('Helvetica-Bold').fontSize(9.2).fillColor(NAVY).text('Important Statements:');
      if (insights.importantStatements.length === 0) {
        doc.font('Helvetica').fontSize(8.8).fillColor(SLATE).text('Not found in transcript.', { indent: 8 });
      } else {
        for (const item of insights.importantStatements) {
          ensureSpace(32);
          doc.font('Helvetica').fontSize(8.8).fillColor(BODY).text(`• ${item.text} (${item.timestamp || 'n/a'}, ${item.confidence} confidence)`, { indent: 8 });
        }
      }
      doc.moveDown(0.3);
      doc.font('Helvetica-Bold').fontSize(9.2).fillColor(NAVY).text('Unanswered Questions:');
      if (insights.unansweredQuestions.length === 0) {
        doc.font('Helvetica').fontSize(8.8).fillColor(SLATE).text('Not found in transcript.', { indent: 8 });
      } else {
        for (const q of insights.unansweredQuestions) {
          ensureSpace(26);
          doc.font('Helvetica').fontSize(8.8).fillColor(BODY).text(`• ${q.text} (${q.timestamp || 'n/a'})`, { indent: 8 });
        }
      }
      doc.moveDown(0.3);
      doc.font('Helvetica-Bold').fontSize(9.2).fillColor(NAVY).text('Suggested Areas for Human Review:');
      for (const area of insights.suggestedHumanReviewAreas) {
        ensureSpace(20);
        doc.font('Helvetica').fontSize(8.8).fillColor(BODY).text(`• ${area}`, { indent: 8 });
      }
    } else {
      doc.font('Helvetica').fontSize(9.5).fillColor(SLATE).text('Not found in transcript.');
    }

    // 10. Confidence Indicators Methodology
    drawSectionTitle('10', 'Confidence Indicators');
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor(BODY)
      .text(
        'Confidence labels (High, Medium, Low) are qualitative review cues reflecting transcript clarity, speaker turn separation, and explicit citation presence. They are NOT statistically calibrated probabilities and must not replace human legal verification.',
        { lineGap: 2.5 }
      );
    doc.moveDown(0.3);
    const highCount = [...entities, ...evidence, ...contradictions].filter((x) => x.confidence === 'High').length;
    const medCount = [...entities, ...evidence, ...contradictions].filter((x) => x.confidence === 'Medium').length;
    const lowCount = [...entities, ...evidence, ...contradictions].filter((x) => x.confidence === 'Low').length;
    drawKeyVal('Finding Summary', `High: ${highCount}  ·  Medium: ${medCount}  ·  Low: ${lowCount}`);

    // 11. Human Review Notes
    drawSectionTitle('11', 'Human Review Notes');
    if (reviewNotes.length === 0) {
      doc.font('Helvetica').fontSize(9).fillColor(SLATE).text('No human review notes recorded yet.');
    } else {
      for (const note of reviewNotes) {
        ensureSpace(34);
        doc
          .font('Helvetica-Bold')
          .fontSize(9)
          .fillColor(NAVY)
          .text(`${note.authorName} (${note.authorRole})  ·  ${note.targetType}  ·  ${note.createdAt.slice(0, 10)}`);
        doc.font('Helvetica').fontSize(8.8).fillColor(BODY).text(note.content, { indent: 8 });
        doc.moveDown(0.25);
      }
    }

    // 12. Limitations and Disclaimer
    drawSectionTitle('12', 'Limitations and Legal Disclaimer');
    ensureSpace(80);
    const boxY = doc.y;
    doc.rect(50, boxY, doc.page.width - 100, 68).fill(LIGHT_BG).strokeColor(RULE).lineWidth(0.75).stroke();
    doc
      .font('Helvetica')
      .fontSize(8.6)
      .fillColor(BODY)
      .text(
        'IMPORTANT NOTICE: Legal Insight Transcriber is an AI-assisted review aid created for academic capstone demonstration and preliminary transcript triage. It is NOT a lawyer, judge, or substitute for qualified legal counsel. AI-generated summaries, extracted entities, evidence references, and potential contradictions may contain errors or omissions and must never be presented as proven facts, admissible evidence, or legal advice. Always verify every quote, timestamp, and speaker assignment against the original authenticated audio recording.',
        60,
        boxY + 10,
        { width: doc.page.width - 120, lineGap: 2 }
      );

    // Add page footers
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc
        .font('Helvetica')
        .fontSize(7.5)
        .fillColor('#64748B')
        .text(
          `Legal Insight Transcriber  ·  ${caseRec.caseNumber}  ·  AI-Assisted Review Only (Not Legal Advice)`,
          50,
          doc.page.height - 34,
          { continued: true }
        )
        .text(`Page ${i + 1} of ${range.count}`, { align: 'right' });
    }

    const pageCount = range.count;
    doc.end();

    stream.on('finish', () => {
      const stats = fs.statSync(outputPath);
      resolve({ pageCount, sizeBytes: stats.size });
    });
    stream.on('error', reject);
  });
}
