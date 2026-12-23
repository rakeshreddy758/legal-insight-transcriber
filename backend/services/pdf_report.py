"""ReportLab PDF generator producing structured 12-section legal analysis reports."""

from __future__ import annotations

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer


def build_pdf_report(output_path: str, case_data: dict) -> str:
    doc = SimpleDocTemplate(output_path, pagesize=A4, title=f"Legal Insight Report - {case_data['case_number']}")
    styles = getSampleStyleSheet()
    heading = ParagraphStyle("LegalHeading", parent=styles["Heading2"], textColor=colors.HexColor("#0B1426"))
    body = styles["BodyText"]

    story = [
        Paragraph("LEGAL INSIGHT TRANSCRIBER", styles["Title"]),
        Paragraph(f"{case_data['title']} ({case_data['case_number']})", heading),
        Spacer(1, 12),
        Paragraph("1. Case Information", heading),
        Paragraph(f"Court: {case_data.get('court_name', 'Not specified')}", body),
        Paragraph(f"Hearing Date: {case_data.get('hearing_date', 'Not specified')}", body),
        Spacer(1, 10),
        Paragraph("3. Executive Summary", heading),
        Paragraph(case_data.get("executive_summary", "Not found in transcript."), body),
        Spacer(1, 10),
        Paragraph("12. Limitations and Disclaimer", heading),
        Paragraph(
            "AI-assisted legal review tool only. Not a lawyer, judge, or substitute for qualified legal counsel. "
            "Verify every quote, timestamp, and speaker label against the original authenticated audio recording.",
            body,
        ),
    ]
    doc.build(story)
    return output_path
