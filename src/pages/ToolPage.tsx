import { getToolById } from '../data/toolsRegistry';
import type { AppRoute } from '../types/tools';
import { ToolShell } from '../components/tool/ToolShell';
import {
  ImageBlurTool,
  ImageCompressorTool,
  ImageConverterTool,
  ImageCropperTool,
  ImageMetadataTool,
  ImageResizerTool,
  ImageRotatorTool,
  ImageWatermarkTool,
  WhiteBackgroundTool,
} from '../components/tools/ImageTools';
import {
  ExactSizeCompressorTool,
  MultiPhotoSheetTool,
  PassportPhotoTool,
  PhotoValidatorTool,
  SignatureResizerTool,
  UploadChecklistTool,
} from '../components/tools/ApplicationTools';
import {
  CompressPdfTool,
  ImagesToPdfTool,
  MergePdfTool,
  PdfMetadataTool,
  PdfOrganizerTool,
  PdfPageNumbersTool,
  PdfToImagesTool,
  PdfToTextTool,
  PdfWatermarkTool,
  SplitPdfTool,
  TextToPdfTool,
} from '../components/tools/PdfTools';
import {
  AttendanceCalculatorTool,
  CaseConverterTool,
  CgpaSgpaTool,
  DateAgeCalculatorTool,
  EmiGstCalculatorTool,
  PasswordGeneratorTool,
  PercentageCalculatorTool,
  PxCmDpiTool,
  QrCodeTool,
  ScientificCalculatorTool,
  TextUtilitiesTool,
  WordCounterTool,
} from '../components/tools/StudentTools';
import {
  CsvToJsonTool,
  FileFormatDetectorTool,
  JsonToCsvTool,
} from '../components/tools/ConverterTools';
import { AiDocumentTool } from '../components/tools/AiDocumentTools';
import {
  ComparePdfTool,
  MicroPdfMakerTool,
  PdfBookletMakerTool,
  PdfColorConverterTool,
  PdfCropAndMarginTool,
  PdfDuplicatePagesTool,
  PdfExtractTablesTool,
  PdfHeadersFootersTool,
  PdfMetadataEditorTool,
  PdfPosterTool,
  PdfSignerTool,
  RemoveBlankPdfPagesTool,
} from '../components/tools/MicroAndAdvancedPdfTools';
import {
  DocxConverterTool,
  MarkupToPdfTool,
  OcrTool,
  PdfToDocxTool,
  PdfToMarkupTool,
  PdfToPptxTool,
  PdfToXlsxTool,
  SpreadsheetConverterTool,
} from '../components/tools/PdfOfficeConversionTools';
import {
  FaviconGeneratorTool,
  ImageAdjustmentsTool,
  ImageBase64Tool,
  ImageCollageMakerTool,
  ImageColorPickerTool,
  ImageCompareTool,
  ImageExifAndUpscaleTool,
  ImageFrameEditorTool,
  SvgToImageTool,
} from '../components/tools/ExpandedImageTools';
import {
  BatchFileRenamerTool,
  CitationGeneratorTool,
  CoverPageGeneratorTool,
  DocumentScannerTool,
  ExamCountdownTool,
  FlashcardQuizTool,
  MathStatsCalculatorTool,
  PhotoSignatureCombinedTool,
  RandomNumberTool,
  TimetableGeneratorTool,
} from '../components/tools/ExpandedStudentAndAppTools';
import {
  CodeFormatterTool,
  CsvViewerEditorTool,
  FileHashGeneratorTool,
  MarkdownConverterTool,
  TextEncryptionTool,
  TextEncodingTool,
  TextExtractGenerateTool,
  ZipCreatorTool,
  ZipExtractorTool,
} from '../components/tools/TextDevArchiveTools';
import {
  AudioCutterTool,
  AudioWaveformTool,
  BarcodeGeneratorTool,
  FinanceCalculatorsTool,
  InvoiceGeneratorTool,
  MediaInfoAndFrameTool,
  StopwatchTimerTool,
  TimezoneConverterTool,
  UnitConverterTool,
  UuidGeneratorTool,
} from '../components/tools/MediaBusinessAndAiTools';

interface ToolPageProps {
  toolId: string;
  onNavigate: (route: AppRoute) => void;
}

function renderToolWorkspace(toolId: string) {
  switch (toolId) {
    // PDF Tools (Original)
    case 'merge-pdf': return <MergePdfTool />;
    case 'split-pdf': return <SplitPdfTool />;
    case 'compress-pdf': return <CompressPdfTool />;
    case 'pdf-to-jpg': return <PdfToImagesTool defaultFormat="image/jpeg" />;
    case 'pdf-to-png': return <PdfToImagesTool defaultFormat="image/png" />;
    case 'jpg-to-pdf':
    case 'png-to-pdf': return <ImagesToPdfTool />;
    case 'rotate-pdf': return <PdfOrganizerTool mode="rotate" />;
    case 'delete-pdf-pages': return <PdfOrganizerTool mode="delete" />;
    case 'extract-pdf-pages': return <PdfOrganizerTool mode="extract" />;
    case 'reorder-pdf-pages': return <PdfOrganizerTool mode="reorder" />;
    case 'add-page-numbers': return <PdfPageNumbersTool />;
    case 'add-pdf-watermark': return <PdfWatermarkTool />;
    case 'pdf-metadata-viewer': return <PdfMetadataTool />;
    case 'pdf-to-text': return <PdfToTextTool />;
    case 'text-to-pdf': return <TextToPdfTool />;

    // Micro PDF, Printing & Advanced PDF
    case 'micro-pdf-maker': return <MicroPdfMakerTool />;
    case 'pdf-booklet-maker': return <PdfBookletMakerTool />;
    case 'pdf-poster-maker': return <PdfPosterTool />;
    case 'duplicate-pdf-pages': return <PdfDuplicatePagesTool />;
    case 'pdf-headers-footers': return <PdfHeadersFootersTool />;
    case 'pdf-grayscale': return <PdfColorConverterTool defaultMode="grayscale" />;
    case 'pdf-black-white': return <PdfColorConverterTool defaultMode="bw" />;
    case 'pdf-invert-colors': return <PdfColorConverterTool defaultMode="invert" />;
    case 'pdf-metadata-editor': return <PdfMetadataEditorTool />;
    case 'pdf-crop-margins': return <PdfCropAndMarginTool mode="crop" />;
    case 'pdf-background-color': return <PdfCropAndMarginTool mode="background" />;
    case 'remove-blank-pdf-pages': return <RemoveBlankPdfPagesTool />;
    case 'compare-pdf-files': return <ComparePdfTool />;
    case 'pdf-signer': return <PdfSignerTool />;
    case 'extract-pdf-tables': return <PdfExtractTablesTool />;
    case 'ocr-pdf-to-text': return <OcrTool sourceType="pdf" />;

    // PDF <-> Office & Markup Conversions
    case 'pdf-to-word': return <PdfToDocxTool />;
    case 'pdf-to-excel': return <PdfToXlsxTool />;
    case 'pdf-to-pptx': return <PdfToPptxTool />;
    case 'pdf-to-html': return <PdfToMarkupTool target="html" />;
    case 'pdf-to-markdown': return <PdfToMarkupTool target="markdown" />;
    case 'pdf-to-rtf': return <PdfToMarkupTool target="rtf" />;
    case 'pdf-to-csv': return <PdfToMarkupTool target="csv" />;
    case 'word-to-pdf': return <DocxConverterTool target="pdf" />;
    case 'word-to-txt': return <DocxConverterTool target="txt" />;
    case 'word-to-html': return <DocxConverterTool target="html" />;
    case 'word-to-markdown': return <DocxConverterTool target="markdown" />;
    case 'excel-to-csv': return <SpreadsheetConverterTool mode="xlsx-to-csv" />;
    case 'excel-to-json': return <SpreadsheetConverterTool mode="xlsx-to-json" />;
    case 'excel-to-pdf': return <SpreadsheetConverterTool mode="xlsx-to-pdf" />;
    case 'csv-to-excel': return <SpreadsheetConverterTool mode="csv-to-xlsx" />;
    case 'csv-to-pdf': return <SpreadsheetConverterTool mode="csv-to-pdf" />;
    case 'markdown-to-pdf': return <MarkupToPdfTool mode="markdown" />;
    case 'html-to-pdf': return <MarkupToPdfTool mode="html" />;

    // Image Tools (Original + Expanded)
    case 'image-compressor': return <ImageCompressorTool />;
    case 'image-resizer': return <ImageResizerTool />;
    case 'image-cropper': return <ImageCropperTool />;
    case 'image-converter': return <ImageConverterTool defaultTarget="image/png" />;
    case 'jpg-to-png': return <ImageConverterTool defaultTarget="image/png" />;
    case 'png-to-jpg':
    case 'webp-to-jpg': return <ImageConverterTool defaultTarget="image/jpeg" />;
    case 'image-rotator': return <ImageRotatorTool />;
    case 'white-background-maker': return <WhiteBackgroundTool />;
    case 'image-watermark': return <ImageWatermarkTool />;
    case 'image-blur': return <ImageBlurTool />;
    case 'image-metadata-viewer': return <ImageMetadataTool />;
    case 'ocr-image-to-text': return <OcrTool sourceType="image" />;
    case 'image-filters': return <ImageAdjustmentsTool preset="custom" />;
    case 'image-grayscale': return <ImageAdjustmentsTool preset="grayscale" />;
    case 'image-black-white': return <ImageAdjustmentsTool preset="bw" />;
    case 'image-invert': return <ImageAdjustmentsTool preset="invert" />;
    case 'image-frame-editor': return <ImageFrameEditorTool />;
    case 'image-collage-maker': return <ImageCollageMakerTool />;
    case 'image-color-picker': return <ImageColorPickerTool />;
    case 'image-compare': return <ImageCompareTool />;
    case 'image-to-base64': return <ImageBase64Tool mode="to-base64" />;
    case 'base64-to-image': return <ImageBase64Tool mode="from-base64" />;
    case 'svg-to-png-jpg': return <SvgToImageTool />;
    case 'favicon-generator': return <FaviconGeneratorTool />;
    case 'image-upscaler': return <ImageExifAndUpscaleTool mode="upscale" />;

    // Application & Form Tools
    case 'passport-photo-maker': return <PassportPhotoTool />;
    case 'multi-photo-sheet': return <MultiPhotoSheetTool />;
    case 'signature-resizer': return <SignatureResizerTool variant="signature" />;
    case 'thumb-impression-resizer': return <SignatureResizerTool variant="thumb" />;
    case 'exact-size-compressor': return <ExactSizeCompressorTool />;
    case 'photo-validator': return <PhotoValidatorTool />;
    case 'upload-checklist': return <UploadChecklistTool />;
    case 'photo-signature-sheet': return <PhotoSignatureCombinedTool />;
    case 'document-scanner': return <DocumentScannerTool />;
    case 'batch-file-renamer': return <BatchFileRenamerTool />;

    // Student, Productivity & Business Utilities
    case 'word-counter': return <WordCounterTool />;
    case 'case-converter': return <CaseConverterTool />;
    case 'text-utilities': return <TextUtilitiesTool />;
    case 'percentage-calculator': return <PercentageCalculatorTool />;
    case 'cgpa-sgpa-calculator': return <CgpaSgpaTool />;
    case 'attendance-calculator': return <AttendanceCalculatorTool />;
    case 'qr-code-generator': return <QrCodeTool />;
    case 'date-age-calculator': return <DateAgeCalculatorTool />;
    case 'emi-gst-calculator': return <EmiGstCalculatorTool />;
    case 'px-cm-dpi-converter': return <PxCmDpiTool />;
    case 'password-generator': return <PasswordGeneratorTool />;
    case 'scientific-calculator': return <ScientificCalculatorTool />;
    case 'cover-page-generator': return <CoverPageGeneratorTool />;
    case 'timetable-generator': return <TimetableGeneratorTool />;
    case 'flashcard-quiz-maker': return <FlashcardQuizTool />;
    case 'citation-generator': return <CitationGeneratorTool />;
    case 'math-stats-calculator': return <MathStatsCalculatorTool />;
    case 'exam-countdown': return <ExamCountdownTool />;
    case 'random-number-generator': return <RandomNumberTool />;
    case 'barcode-generator': return <BarcodeGeneratorTool />;
    case 'invoice-generator': return <InvoiceGeneratorTool />;
    case 'finance-calculators': return <FinanceCalculatorsTool />;
    case 'unit-converter': return <UnitConverterTool />;
    case 'timezone-converter': return <TimezoneConverterTool />;
    case 'uuid-generator': return <UuidGeneratorTool />;
    case 'stopwatch-timer': return <StopwatchTimerTool />;

    // Converters, Text, Dev, Archive & Media
    case 'json-to-csv': return <JsonToCsvTool />;
    case 'csv-to-json': return <CsvToJsonTool />;
    case 'file-format-detector': return <FileFormatDetectorTool />;
    case 'text-encoding': return <TextEncodingTool />;
    case 'markdown-converter': return <MarkdownConverterTool />;
    case 'text-extract-generate': return <TextExtractGenerateTool />;
    case 'text-encryption': return <TextEncryptionTool />;
    case 'json-formatter': return <CodeFormatterTool defaultMode="json" />;
    case 'xml-formatter': return <CodeFormatterTool defaultMode="xml" />;
    case 'yaml-json-converter': return <CodeFormatterTool defaultMode="json-yaml" />;
    case 'sql-formatter': return <CodeFormatterTool defaultMode="sql" />;
    case 'zip-creator': return <ZipCreatorTool />;
    case 'zip-extractor': return <ZipExtractorTool />;
    case 'file-hash-generator': return <FileHashGeneratorTool />;
    case 'csv-viewer-editor': return <CsvViewerEditorTool />;
    case 'video-frame-extractor': return <MediaInfoAndFrameTool mode="frame" />;
    case 'media-metadata-inspector': return <MediaInfoAndFrameTool mode="info" />;
    case 'audio-waveform-generator': return <AudioWaveformTool />;
    case 'audio-cutter-wav': return <AudioCutterTool />;

    // Optional AI Document Tools
    case 'ai-summarizer': return <AiDocumentTool task="summarize" />;
    case 'ai-chat-doc': return <AiDocumentTool task="chat" />;
    case 'ai-resume-analyzer': return <AiDocumentTool task="resume" />;
    case 'ai-notification-analyzer': return <AiDocumentTool task="notification" />;
    case 'ai-translator': return <AiDocumentTool task="translate" />;
    case 'ai-study-guide': return <AiDocumentTool task="study-guide" />;
    case 'ai-quiz-flashcards': return <AiDocumentTool task="quiz-flashcards" />;
    case 'ai-cover-letter': return <AiDocumentTool task="cover-letter" />;
    case 'ai-rewriter': return <AiDocumentTool task="rewrite" />;
    case 'ai-grammar-checker': return <AiDocumentTool task="grammar" />;
    case 'ai-meeting-notes': return <AiDocumentTool task="meeting-notes" />;
    case 'ai-doc-compare': return <AiDocumentTool task="doc-compare" />;
    case 'ai-table-extractor': return <AiDocumentTool task="table-extract" />;

    default:
      return null;
  }
}

export function ToolPage({ toolId, onNavigate }: ToolPageProps) {
  const tool = getToolById(toolId);

  if (!tool) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Tool not found</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          The requested tool link does not exist in FileSaathi.
        </p>
        <button
          type="button"
          onClick={() => onNavigate({ page: 'all-tools' })}
          className="h-10 px-5 rounded-lg bg-blue-700 text-white text-sm font-medium cursor-pointer"
        >
          Browse All Tools
        </button>
      </div>
    );
  }

  return (
    <ToolShell tool={tool} onNavigate={onNavigate}>
      {renderToolWorkspace(tool.id)}
    </ToolShell>
  );
}
