"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Upload, Download, RefreshCw, Loader2, Eye, EyeOff, Zap } from "lucide-react";
import {
  parseSVG,
  numberDots,
  generateNumberedSVG,
  removeLines,
  createSampleSVG,
  type ParsedSVG,
  type NumberPlacement,
} from "@/lib/puzzle-numberer";

export default function PuzzleNumbererPage() {
  const [originalSVG, setOriginalSVG] = useState<string>("");
  const [parsedSVG, setParsedSVG] = useState<ParsedSVG | null>(null);
  const [placements, setPlacements] = useState<NumberPlacement[]>([]);
  const [numberedSVG, setNumberedSVG] = useState<string>("");
  const [showLines, setShowLines] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fontSize, setFontSize] = useState(14);
  const [activeTab, setActiveTab] = useState("upload");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  // Handle file upload
  const handleFileUpload = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith(".svg")) {
      setError("Please upload an SVG file");
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target?.result as string;
      setOriginalSVG(content);
      setError(null);
      setParsedSVG(null);
      setPlacements([]);
      setNumberedSVG("");
    };
    reader.onerror = () => {
      setError("Failed to read file");
    };
    reader.readAsText(file);
  }, []);

  // Load sample SVG
  const loadSampleSVG = useCallback(() => {
    const sample = createSampleSVG();
    setOriginalSVG(sample);
    setError(null);
    setParsedSVG(null);
    setPlacements([]);
    setNumberedSVG("");
  }, []);

  // Process the SVG
  const processSVG = useCallback(async () => {
    if (!originalSVG) {
      setError("Please upload an SVG file first");
      return;
    }

    setIsProcessing(true);
    setError(null);

    try {
      // Small delay to allow UI to update
      await new Promise(resolve => setTimeout(resolve, 50));

      // Parse the SVG
      const parsed = parseSVG(originalSVG);
      setParsedSVG(parsed);

      if (parsed.dots.size === 0) {
        setError("No dots found in the SVG. Make sure the SVG contains: circle elements, use elements, or small filled paths for dots.");
        setIsProcessing(false);
        return;
      }

      console.log(`Parsed SVG: ${parsed.dots.size} dots/stars found, ${parsed.lines.length} lines`);
      Array.from(parsed.dots.values()).forEach(dot => {
        console.log(`  - ${dot.id}: (${dot.x.toFixed(1)}, ${dot.y.toFixed(1)}) ${dot.isStar ? 'STAR' : 'dot'}`);
      });

      // Number the dots
      const numberPlacements = numberDots(parsed);
      setPlacements(numberPlacements);

      // Generate the numbered SVG
      const numbered = generateNumberedSVG(parsed, numberPlacements);
      setNumberedSVG(numbered);

      setActiveTab("preview");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to process SVG");
    } finally {
      setIsProcessing(false);
    }
  }, [originalSVG]);

  // Re-process with updated settings
  const reprocessWithSettings = useCallback(() => {
    if (!parsedSVG || placements.length === 0) return;

    // Regenerate with current settings
    const numbered = generateNumberedSVG(parsedSVG, placements);
    setNumberedSVG(numbered);
  }, [parsedSVG, placements]);

  // Get display SVG (with or without lines)
  const getDisplaySVG = useCallback(() => {
    if (!numberedSVG) return "";
    return showLines ? numberedSVG : removeLines(numberedSVG);
  }, [numberedSVG, showLines]);

  // Download SVG
  const downloadSVG = useCallback((withLines: boolean) => {
    const svgContent = withLines ? numberedSVG : removeLines(numberedSVG);
    const blob = new Blob([svgContent], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = withLines ? "puzzle-numbered.svg" : "puzzle-final.svg";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [numberedSVG]);

  // Drag and drop handlers
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const file = e.dataTransfer.files?.[0];
    if (!file) return;

    if (!file.name.endsWith(".svg")) {
      setError("Please upload an SVG file");
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = ev.target?.result as string;
      setOriginalSVG(content);
      setError(null);
      setParsedSVG(null);
      setPlacements([]);
      setNumberedSVG("");
    };
    reader.readAsText(file);
  }, []);

  return (
    <div className="container mx-auto py-8 px-4 max-w-6xl">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">Connect-the-Dots Puzzle Numberer</h1>
        <p className="text-muted-foreground">
          Upload an SVG with dots (circles), stars (endpoints), and line segments.
          This tool will automatically add sequential numbers to create a connect-the-dots puzzle.
        </p>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="upload">1. Upload SVG</TabsTrigger>
          <TabsTrigger value="preview" disabled={!numberedSVG}>2. Preview</TabsTrigger>
          <TabsTrigger value="export" disabled={!numberedSVG}>3. Export</TabsTrigger>
        </TabsList>

        {/* Upload Tab */}
        <TabsContent value="upload" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Upload Your SVG</CardTitle>
              <CardDescription>
                Upload an SVG file containing dots (circle elements), stars (polygon elements), and line segments.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* File Upload Area */}
              <div
                className="border-2 border-dashed rounded-lg p-8 text-center cursor-pointer hover:border-primary/50 transition-colors"
                onDragOver={handleDragOver}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".svg"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <Upload className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
                <p className="text-lg font-medium">Drop your SVG file here</p>
                <p className="text-sm text-muted-foreground">or click to browse</p>
              </div>

              {/* Or use sample */}
              <div className="flex items-center justify-center gap-4">
                <div className="h-px bg-border flex-1" />
                <span className="text-sm text-muted-foreground">or</span>
                <div className="h-px bg-border flex-1" />
              </div>

              <Button
                variant="outline"
                className="w-full"
                onClick={loadSampleSVG}
              >
                <Zap className="mr-2 h-4 w-4" />
                Load Sample SVG
              </Button>

              {/* Preview original */}
              {originalSVG && (
                <div className="mt-4">
                  <Label className="mb-2 block">Original SVG Preview</Label>
                  <div
                    className="border rounded-lg p-4 bg-white overflow-auto max-h-[400px]"
                    dangerouslySetInnerHTML={{ __html: originalSVG }}
                  />
                </div>
              )}

              {/* Error message */}
              {error && (
                <div className="p-4 bg-destructive/10 text-destructive rounded-lg">
                  {error}
                </div>
              )}

              {/* Process Button */}
              <Button
                className="w-full"
                size="lg"
                onClick={processSVG}
                disabled={!originalSVG || isProcessing}
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    <RefreshCw className="mr-2 h-4 w-4" />
                    Add Numbers to Puzzle
                  </>
                )}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Preview Tab */}
        <TabsContent value="preview" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-[1fr_300px]">
            {/* Preview Panel */}
            <Card>
              <CardHeader>
                <CardTitle>Numbered Puzzle Preview</CardTitle>
                <CardDescription>
                  {parsedSVG && (
                    <span>
                      Found {parsedSVG.dots.size} dots and {parsedSVG.lines.length} line segments.
                      Numbers assigned: {placements.length}
                    </span>
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div
                  ref={canvasRef}
                  className="border rounded-lg p-4 bg-white overflow-auto max-h-[600px]"
                  dangerouslySetInnerHTML={{ __html: getDisplaySVG() }}
                />
              </CardContent>
            </Card>

            {/* Settings Panel */}
            <Card>
              <CardHeader>
                <CardTitle>Display Settings</CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Toggle Lines */}
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label>Show Lines</Label>
                    <p className="text-sm text-muted-foreground">
                      Toggle line visibility
                    </p>
                  </div>
                  <Switch
                    checked={showLines}
                    onCheckedChange={setShowLines}
                  />
                </div>

                {/* Stats */}
                <div className="pt-4 border-t space-y-2">
                  <h4 className="font-medium">Detection Results</h4>
                  {parsedSVG && (
                    <dl className="text-sm space-y-1">
                      <div className="flex justify-between">
                        <dt className="text-muted-foreground">Total Elements:</dt>
                        <dd>{parsedSVG.dots.size}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-muted-foreground">Regular Dots:</dt>
                        <dd>{Array.from(parsedSVG.dots.values()).filter(d => !d.isStar).length}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-muted-foreground">Star Endpoints:</dt>
                        <dd>{Array.from(parsedSVG.dots.values()).filter(d => d.isStar).length}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-muted-foreground">Numbers Added:</dt>
                        <dd className="font-semibold text-green-600">{placements.length}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-muted-foreground">Line Segments:</dt>
                        <dd>{parsedSVG.lines.length}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-muted-foreground">Canvas Size:</dt>
                        <dd>{Math.round(parsedSVG.width)} x {Math.round(parsedSVG.height)}</dd>
                      </div>
                    </dl>
                  )}
                </div>

                {/* Debug info */}
                {parsedSVG && parsedSVG.dots.size > 0 && (
                  <div className="pt-4 border-t">
                    <details className="text-xs">
                      <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
                        Debug: Element Details
                      </summary>
                      <div className="mt-2 max-h-40 overflow-auto bg-muted/50 rounded p-2">
                        {Array.from(parsedSVG.dots.values()).slice(0, 20).map((dot, i) => (
                          <div key={dot.id} className="py-0.5">
                            {i + 1}. {dot.id}: ({Math.round(dot.x)}, {Math.round(dot.y)})
                            {dot.isStar ? ' ★' : ' •'}
                          </div>
                        ))}
                        {parsedSVG.dots.size > 20 && (
                          <div className="text-muted-foreground">...and {parsedSVG.dots.size - 20} more</div>
                        )}
                      </div>
                    </details>
                  </div>
                )}

                {/* Re-process button */}
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={processSVG}
                >
                  <RefreshCw className="mr-2 h-4 w-4" />
                  Re-process
                </Button>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Export Tab */}
        <TabsContent value="export" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Export Options</CardTitle>
              <CardDescription>
                Download your numbered connect-the-dots puzzle
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                {/* Download with lines */}
                <Card className="border-2">
                  <CardHeader>
                    <CardTitle className="text-lg flex items-center gap-2">
                      <Eye className="h-5 w-5" />
                      With Guide Lines
                    </CardTitle>
                    <CardDescription>
                      Includes the original line segments for reference
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Button
                      className="w-full"
                      onClick={() => downloadSVG(true)}
                    >
                      <Download className="mr-2 h-4 w-4" />
                      Download SVG
                    </Button>
                  </CardContent>
                </Card>

                {/* Download without lines (final puzzle) */}
                <Card className="border-2 border-primary">
                  <CardHeader>
                    <CardTitle className="text-lg flex items-center gap-2">
                      <EyeOff className="h-5 w-5" />
                      Final Puzzle (No Lines)
                    </CardTitle>
                    <CardDescription>
                      Lines removed - ready for solving
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Button
                      className="w-full"
                      variant="default"
                      onClick={() => downloadSVG(false)}
                    >
                      <Download className="mr-2 h-4 w-4" />
                      Download SVG
                    </Button>
                  </CardContent>
                </Card>
              </div>

              {/* Preview both versions */}
              <div className="grid gap-4 sm:grid-cols-2 mt-8">
                <div>
                  <Label className="mb-2 block">With Lines</Label>
                  <div
                    className="border rounded-lg p-4 bg-white overflow-auto max-h-[300px]"
                    dangerouslySetInnerHTML={{ __html: numberedSVG }}
                  />
                </div>
                <div>
                  <Label className="mb-2 block">Without Lines (Final)</Label>
                  <div
                    className="border rounded-lg p-4 bg-white overflow-auto max-h-[300px]"
                    dangerouslySetInnerHTML={{ __html: removeLines(numberedSVG) }}
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Instructions */}
      <Card className="mt-8">
        <CardHeader>
          <CardTitle>How to Use</CardTitle>
        </CardHeader>
        <CardContent className="prose prose-sm max-w-none">
          <ol className="list-decimal list-inside space-y-2">
            <li>
              <strong>Prepare your SVG:</strong> Create an SVG with:
              <ul className="list-disc list-inside ml-4 mt-1">
                <li><code>&lt;circle&gt;</code> elements for dots</li>
                <li><code>&lt;polygon&gt;</code> elements with star shapes for endpoints</li>
                <li><code>&lt;line&gt;</code> or <code>&lt;polyline&gt;</code> elements connecting the dots</li>
              </ul>
            </li>
            <li>
              <strong>Upload:</strong> Drag and drop your SVG file or click to browse
            </li>
            <li>
              <strong>Process:</strong> Click &quot;Add Numbers to Puzzle&quot; to automatically number the dots
            </li>
            <li>
              <strong>Preview:</strong> Review the numbered puzzle and toggle line visibility
            </li>
            <li>
              <strong>Export:</strong> Download with guide lines (for reference) or without (final puzzle)
            </li>
          </ol>

          <h4 className="mt-4 font-semibold">Numbering Rules:</h4>
          <ul className="list-disc list-inside space-y-1">
            <li>Numbers start from non-star endpoints and end at stars</li>
            <li>High-density areas receive smaller font sizes for better fit</li>
            <li>Numbers are positioned to avoid overlapping with dots, lines, and other numbers</li>
            <li>Connected paths are numbered continuously</li>
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
