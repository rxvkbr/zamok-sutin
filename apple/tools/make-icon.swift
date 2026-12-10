// Draws the app icon: a night castle under a crescent moon, warm windows and a few sparks.
// Run: swift tools/make-icon.swift <out.png>
import AppKit

let S: CGFloat = 1024
let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(S), pixelsHigh: Int(S), bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
let g = NSGraphicsContext(bitmapImageRep: rep)!.cgContext
func c(_ r: CGFloat, _ gg: CGFloat, _ b: CGFloat, _ a: CGFloat = 1) -> CGColor { CGColor(red: r/255, green: gg/255, blue: b/255, alpha: a) }

// sky
let sky = CGGradient(colorsSpace: nil, colors: [c(52, 40, 96), c(22, 20, 52), c(6, 8, 18)] as CFArray, locations: [0, 0.55, 1])!
g.drawLinearGradient(sky, start: CGPoint(x: 0, y: S), end: CGPoint(x: 0, y: 0), options: [])

// stars
var seed: UInt64 = 7
func rnd() -> CGFloat { seed = seed &* 6364136223846793005 &+ 1442695040888963407; return CGFloat(seed >> 33) / CGFloat(1 << 31) }
for _ in 0..<70 {
    let x = rnd() * S, y = S * 0.42 + rnd() * S * 0.58, r = 1.5 + rnd() * 3.5
    g.setFillColor(c(255, 240, 210, 0.35 + rnd() * 0.5)); g.fillEllipse(in: CGRect(x: x, y: y, width: r, height: r))
}

// moon glow + crescent
let mc = CGPoint(x: S * 0.70, y: S * 0.74)
let glow = CGGradient(colorsSpace: nil, colors: [c(255, 226, 160, 0.45), c(255, 226, 160, 0)] as CFArray, locations: [0, 1])!
g.drawRadialGradient(glow, startCenter: mc, startRadius: 0, endCenter: mc, endRadius: 300, options: [])
g.setFillColor(c(255, 236, 196)); g.fillEllipse(in: CGRect(x: mc.x - 120, y: mc.y - 120, width: 240, height: 240))
g.setBlendMode(.normal)
g.saveGState(); g.addEllipse(in: CGRect(x: mc.x - 72, y: mc.y - 78, width: 236, height: 236)); g.clip()
g.drawLinearGradient(sky, start: CGPoint(x: 0, y: S), end: CGPoint(x: 0, y: 0), options: [])
g.setFillColor(c(255, 226, 160, 0.10)); g.fill(CGRect(x: 0, y: 0, width: S, height: S)); g.restoreGState()

// castle silhouette
let ink = c(8, 9, 20)
g.setFillColor(ink)
func rect(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat) { g.fill(CGRect(x: x, y: y, width: w, height: h)) }
func roof(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat) {
    g.move(to: CGPoint(x: x - 14, y: y)); g.addLine(to: CGPoint(x: x + w / 2, y: y + h)); g.addLine(to: CGPoint(x: x + w + 14, y: y)); g.closePath(); g.fillPath()
}
rect(0, 0, S, 210)                      // ground
rect(150, 150, 724, 250)                // wall
for i in 0..<12 { rect(150 + CGFloat(i) * 62, 400, 34, 34) } // battlements
rect(180, 150, 150, 420); roof(180, 570, 150, 150)   // left tower
rect(430, 150, 170, 560); roof(430, 710, 170, 190)   // keep
rect(700, 150, 130, 360); roof(700, 510, 130, 130)   // right tower

// warm windows
func window(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat = 30, _ h: CGFloat = 50) {
    let p = CGPoint(x: x + w / 2, y: y + h / 2)
    let wg = CGGradient(colorsSpace: nil, colors: [c(255, 190, 100, 0.55), c(255, 170, 80, 0)] as CFArray, locations: [0, 1])!
    g.drawRadialGradient(wg, startCenter: p, startRadius: 0, endCenter: p, endRadius: 70, options: [])
    let path = CGMutablePath(); path.addRect(CGRect(x: x, y: y, width: w, height: h - w / 2))
    path.addArc(center: CGPoint(x: x + w / 2, y: y + h - w / 2), radius: w / 2, startAngle: 0, endAngle: .pi, clockwise: false)
    g.addPath(path); g.setFillColor(c(255, 205, 120)); g.fillPath()
}
window(238, 440); window(500, 560, 34, 60); window(546, 560, 34, 60); window(500, 400, 34, 60)
window(748, 390); window(290, 240); window(640, 250); window(380, 260)
// door
g.setFillColor(c(255, 180, 90, 0.9))
let door = CGMutablePath(); door.addRect(CGRect(x: 482, y: 150, width: 66, height: 70)); door.addArc(center: CGPoint(x: 515, y: 220), radius: 33, startAngle: 0, endAngle: .pi, clockwise: false)
g.addPath(door); g.fillPath()

// sparks
func spark(_ x: CGFloat, _ y: CGFloat, _ r: CGFloat, _ col: CGColor) {
    let sg = CGGradient(colorsSpace: nil, colors: [col, col.copy(alpha: 0)!] as CFArray, locations: [0, 1])!
    g.drawRadialGradient(sg, startCenter: CGPoint(x: x, y: y), startRadius: 0, endCenter: CGPoint(x: x, y: y), endRadius: r * 3, options: [])
    g.setFillColor(c(255, 255, 240))
    g.move(to: CGPoint(x: x, y: y + r)); g.addLine(to: CGPoint(x: x + r * 0.22, y: y + r * 0.22)); g.addLine(to: CGPoint(x: x + r, y: y))
    g.addLine(to: CGPoint(x: x + r * 0.22, y: y - r * 0.22)); g.addLine(to: CGPoint(x: x, y: y - r)); g.addLine(to: CGPoint(x: x - r * 0.22, y: y - r * 0.22))
    g.addLine(to: CGPoint(x: x - r, y: y)); g.addLine(to: CGPoint(x: x - r * 0.22, y: y + r * 0.22)); g.closePath(); g.fillPath()
}
spark(330, 820, 30, c(114, 226, 210, 0.8))
spark(880, 380, 22, c(240, 165, 88, 0.9))
spark(120, 620, 18, c(114, 226, 210, 0.7))
// App Store icons may not carry alpha: flatten onto an opaque bitmap.
let cg = g.makeImage()!
let flat = CGContext(data: nil, width: Int(S), height: Int(S), bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
flat.draw(cg, in: CGRect(x: 0, y: 0, width: S, height: S))
let out = NSBitmapImageRep(cgImage: flat.makeImage()!)
try! out.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
