// Creates the castle's Game Center achievements and leaderboards in App Store Connect from apple/App/GameCenter.json
// and uploads the badges from apple/GameCenter/images. Safe to run again: what already exists is updated, not duplicated.
//
//   swift apple/tools/gamecenter.swift --key ~/Downloads/AuthKey_ABC123XYZ.p8 --issuer 69a6de7f-…
//   swift apple/tools/gamecenter.swift … --dry-run     only show what would change
//   swift apple/tools/gamecenter.swift … --add-to-review [--platform IOS|MAC_OS] [--dry-run]
//       puts every achievement and leaderboard from GameCenter.json into the app's draft review submission
//       (the one that waits for "Submit for Review"), making the draft if there is none. It never submits.
//
// The key comes from App Store Connect → Users and Access → Integrations → App Store Connect API (role App Manager).
// The key ID is read from the file name AuthKey_<ID>.p8, or pass --key-id. Needs only Swift (Xcode), no packages.
import CryptoKit
import Foundation

let bundleID = "com.rxvkbr.zamoksutin"
let locales = ["uk": "uk", "en": "en-US"]   // manifest language → App Store Connect locale
// The manifest also holds a draft in "zh". Add "zh": "zh-Hans" here only after a native speaker has proofread it.
let api = URL(string: "https://api.appstoreconnect.apple.com")!

// MARK: arguments

var options: [String: String] = [:]
var dryRun = false
var addToReview = false
do {
    var it = CommandLine.arguments.dropFirst().makeIterator()
    while let a = it.next() {
        if a == "--dry-run" { dryRun = true } else if a == "--add-to-review" { addToReview = true }
        else if a.hasPrefix("--"), let v = it.next() { options[String(a.dropFirst(2))] = v }
    }
}
func fail(_ message: String) -> Never { FileHandle.standardError.write((message + "\n").data(using: .utf8)!); exit(1) }
guard let keyPath = options["key"].map({ NSString(string: $0).expandingTildeInPath }), let issuer = options["issuer"] else {
    fail("Usage: swift apple/tools/gamecenter.swift --key AuthKey_<ID>.p8 --issuer <issuer id> [--key-id <ID>] [--dry-run] [--add-to-review [--platform IOS|MAC_OS]]")
}
let keyID = options["key-id"] ?? URL(fileURLWithPath: keyPath).deletingPathExtension().lastPathComponent
    .replacingOccurrences(of: "AuthKey_", with: "")
guard let pem = try? String(contentsOfFile: keyPath, encoding: .utf8), let key = try? P256.Signing.PrivateKey(pemRepresentation: pem) else {
    fail("Cannot read the key at \(keyPath)")
}

let repo = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
let manifestURL = repo.appendingPathComponent("App/GameCenter.json")
let imagesURL = repo.appendingPathComponent("GameCenter/images")
guard let manifestData = try? Data(contentsOf: manifestURL),
      let manifest = try? JSONSerialization.jsonObject(with: manifestData) as? [String: Any],
      let achievements = manifest["achievements"] as? [[String: Any]],
      let leaderboards = manifest["leaderboards"] as? [[String: Any]] else { fail("Cannot read \(manifestURL.path)") }

// MARK: HTTP

func b64url(_ d: Data) -> String {
    d.base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
}
func token() -> String {
    let now = Int(Date().timeIntervalSince1970)
    let header = b64url(try! JSONSerialization.data(withJSONObject: ["alg": "ES256", "kid": keyID, "typ": "JWT"]))
    let claims = b64url(try! JSONSerialization.data(withJSONObject: ["iss": issuer, "iat": now, "exp": now + 1100, "aud": "appstoreconnect-v1"]))
    let signature = try! key.signature(for: Data((header + "." + claims).utf8))
    return header + "." + claims + "." + b64url(signature.rawRepresentation)
}

typealias JSON = [String: Any]
struct APIError: Error, CustomStringConvertible { let status: Int; let body: String; var description: String { "HTTP \(status): \(body)" } }

@discardableResult
func call(_ method: String, _ path: String, _ body: JSON? = nil) async throws -> JSON {
    var req = URLRequest(url: URL(string: path, relativeTo: api)!)
    req.httpMethod = method
    req.setValue("Bearer " + token(), forHTTPHeaderField: "Authorization")
    if let body { req.httpBody = try JSONSerialization.data(withJSONObject: body); req.setValue("application/json", forHTTPHeaderField: "Content-Type") }
    let (data, response) = try await URLSession.shared.data(for: req)
    let status = (response as? HTTPURLResponse)?.statusCode ?? 0
    guard (200..<300).contains(status) else {
        if status == 401 { fail("App Store Connect did not accept the key (401). Check the key ID and the issuer ID.") }
        throw APIError(status: status, body: String(data: data, encoding: .utf8) ?? "")
    }
    return data.isEmpty ? [:] : (try JSONSerialization.jsonObject(with: data) as? JSON ?? [:])
}
func list(_ path: String) async throws -> [JSON] {
    var out: [JSON] = []
    var next: String? = path
    while let p = next {
        let r = try await call("GET", p)
        out += r["data"] as? [JSON] ?? []
        next = (r["links"] as? JSON)?["next"] as? String
    }
    return out
}
func attrs(_ o: JSON) -> JSON { o["attributes"] as? JSON ?? [:] }
func id(_ o: JSON) -> String { o["id"] as? String ?? "" }
func rel(_ name: String, _ type: String, _ id: String) -> JSON { [name: ["data": ["type": type, "id": id]]] }

var problems = 0
@MainActor func step(_ what: String, _ work: () async throws -> Void) async {
    do { try await work() } catch { problems += 1; print("  ✗ \(what): \(error)") }
}

/// Reserves, uploads and commits an image (App Store Connect's asset upload flow).
func upload(_ file: URL, type: String, relation: JSON) async throws {
    let data = try Data(contentsOf: file)
    let made = try await call("POST", "/v1/\(type)", ["data": ["type": type,
        "attributes": ["fileName": file.lastPathComponent, "fileSize": data.count], "relationships": relation]])
    guard let obj = made["data"] as? JSON else { throw APIError(status: 0, body: "no image reservation") }
    for op in attrs(obj)["uploadOperations"] as? [JSON] ?? [] {
        var req = URLRequest(url: URL(string: op["url"] as! String)!)
        req.httpMethod = op["method"] as? String ?? "PUT"
        for h in op["requestHeaders"] as? [JSON] ?? [] { req.setValue(h["value"] as? String, forHTTPHeaderField: h["name"] as! String) }
        let offset = op["offset"] as? Int ?? 0, length = op["length"] as? Int ?? data.count
        let (_, response) = try await URLSession.shared.upload(for: req, from: data.subdata(in: offset..<offset + length))
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(status) else { throw APIError(status: status, body: "image upload") }
    }
    try await call("PATCH", "/v1/\(type)/\(id(obj))", ["data": ["type": type, "id": id(obj), "attributes": ["uploaded": true]]])
}

// MARK: review submission

/// Puts the editable version of every achievement and leaderboard from the manifest into the draft review submission.
/// A draft is a submission in state READY_FOR_REVIEW: App Store Connect shows it under "Draft Submissions".
/// Review submissions belong to one platform, so the draft for --platform (IOS by default) is used or made.
/// Items already in the draft are skipped, so running it again is safe. Nothing here submits for review.
@MainActor func addAllToReview(appID: String, detailID: String) async {
    let platform = (options["platform"] ?? "IOS").uppercased()
    guard ["IOS", "MAC_OS"].contains(platform) else { fail("--platform must be IOS or MAC_OS") }
    var submissionID = ""
    var inDraft = Set<String>()   // "type/id" of the versions already in the draft
    do {
        let drafts = try await list("/v1/reviewSubmissions?filter%5Bapp%5D=\(appID)&filter%5Bstate%5D=READY_FOR_REVIEW&filter%5Bplatform%5D=\(platform)")
        if let draft = drafts.first {
            submissionID = id(draft)
            for item in try await list("/v1/reviewSubmissions/\(submissionID)/items?limit=200") {
                for (_, r) in item["relationships"] as? JSON ?? [:] {
                    if let d = (r as? JSON)?["data"] as? JSON, let t = d["type"] as? String, let i = d["id"] as? String { inDraft.insert(t + "/" + i) }
                }
            }
            print("Draft review submission \(submissionID) (\(platform)), \(inDraft.count) item(s) in it already")
        } else if dryRun {
            print("No draft review submission for \(platform) yet: one would be made")
        } else {
            let r = try await call("POST", "/v1/reviewSubmissions", ["data": ["type": "reviewSubmissions",
                "attributes": ["platform": platform], "relationships": rel("app", "apps", appID)]])
            submissionID = (r["data"] as? JSON).map(id) ?? ""
            print("Made a draft review submission \(submissionID) (\(platform))")
        }
    } catch { fail("Cannot read or make the draft review submission: \(error)") }
    print("")

    // kind: achievements or leaderboards; versionType and relation name the review item's link
    let kinds: [(String, [JSON], String, String)] = [
        ("Achievements", achievements, "gameCenterAchievementVersions", "gameCenterAchievementVersion"),
        ("Leaderboards", leaderboards, "gameCenterLeaderboardVersions", "gameCenterLeaderboardVersion")]
    for (kind, manifestItems, versionType, relation) in kinds {
        let wanted = Set(manifestItems.compactMap { $0["id"] as? String })
        var found: [String: String] = [:]   // vendor id → resource id
        await step("list \(kind.lowercased())") {
            for o in try await list("/v1/gameCenterDetails/\(detailID)/gameCenter\(kind)V2?limit=200") {
                if let vid = attrs(o)["vendorIdentifier"] as? String, wanted.contains(vid) { found[vid] = id(o) }
            }
        }
        print("\(kind): \(found.count) of \(wanted.count) found in App Store Connect")
        var added = 0, already = 0, other = 0
        for vid in wanted.sorted() {
            guard let objID = found[vid] else { print("  ✗ \(vid) is not in App Store Connect: run the script without --add-to-review first"); problems += 1; continue }
            await step(vid) {
                let path = kind == "Achievements" ? "/v2/gameCenterAchievements/\(objID)/versions" : "/v2/gameCenterLeaderboards/\(objID)/versions"
                let versions = try await list(path + "?limit=50")
                if versions.contains(where: { inDraft.contains(versionType + "/" + id($0)) }) { already += 1; return }
                guard let v = versions.first(where: { attrs($0)["state"] as? String == "PREPARE_FOR_SUBMISSION" }) else {
                    other += 1
                    print("  · \(vid): no version waiting for review (\(versions.map { attrs($0)["state"] as? String ?? "?" }.joined(separator: ", ")))")
                    return
                }
                if dryRun { print("  + \(vid)"); added += 1; return }
                try await call("POST", "/v1/reviewSubmissionItems", ["data": ["type": "reviewSubmissionItems", "relationships":
                    rel("reviewSubmission", "reviewSubmissions", submissionID).merging(rel(relation, versionType, id(v))) { a, _ in a }]])
                print("  ✓ \(vid)")
                added += 1
            }
        }
        print("  \(dryRun ? "would add" : "added") \(added), already in the draft \(already)\(other > 0 ? ", not waiting for review \(other)" : "")\n")
    }
}

// MARK: run

print(dryRun ? "Dry run: nothing will change.\n" : "")
guard let app = try await call("GET", "/v1/apps?filter%5BbundleId%5D=\(bundleID)")["data"] as? [JSON], let appID = app.first.map(id) else {
    fail("No app with bundle ID \(bundleID) in App Store Connect.")
}
print("App \(appID)")

var detailID: String
do {
    let r = try await call("GET", "/v1/apps/\(appID)/gameCenterDetail")
    detailID = (r["data"] as? JSON).map(id) ?? ""
} catch let e as APIError where e.status == 404 { detailID = "" }
if addToReview {
    if detailID.isEmpty { fail("Game Center is not on for the app yet. Run the script without --add-to-review first.") }
    await addAllToReview(appID: appID, detailID: detailID)
    print(problems == 0 ? "\nDone. Nothing was submitted: press Submit for Review in App Store Connect when the draft is complete."
                        : "\nDone with \(problems) problem(s), shown with ✗ above. Running the script again retries them.")
    exit(problems == 0 ? 0 : 1)
}
if detailID.isEmpty {
    print("Turning Game Center on for the app")
    if dryRun { print("\n(dry run stops here: Game Center is not on yet)"); exit(0) }
    let r = try await call("POST", "/v1/gameCenterDetails", ["data": ["type": "gameCenterDetails", "relationships": rel("app", "apps", appID)]])
    detailID = (r["data"] as? JSON).map(id) ?? ""
}
print("Game Center \(detailID)\n")

// Achievements
let haveAch = Dictionary(try await list("/v1/gameCenterDetails/\(detailID)/gameCenterAchievements?limit=200").map { (attrs($0)["vendorIdentifier"] as? String ?? "", $0) },
                         uniquingKeysWith: { a, _ in a })
for a in achievements {
    let vid = a["id"] as! String, points = a["points"] as! Int
    let en = a["en"] as! JSON
    print("• \(vid)  \(points)  \((a["uk"] as! JSON)["name"]!)")
    var achID = haveAch[vid].map(id)
    if achID == nil {
        if dryRun { print("  + new achievement"); continue }
        await step("create") {
            let r = try await call("POST", "/v1/gameCenterAchievements", ["data": ["type": "gameCenterAchievements",
                "attributes": ["referenceName": en["name"]!, "vendorIdentifier": vid, "points": points, "showBeforeEarned": true, "repeatable": false],
                "relationships": rel("gameCenterDetail", "gameCenterDetails", detailID)]])
            achID = (r["data"] as? JSON).map(id)
        }
    } else if let old = attrs(haveAch[vid]!)["points"] as? Int, old != points, !dryRun {
        await step("points") { try await call("PATCH", "/v1/gameCenterAchievements/\(achID!)",
            ["data": ["type": "gameCenterAchievements", "id": achID!, "attributes": ["points": points]]]) }
    }
    guard let achID else { continue }
    var locs: [String: JSON] = [:]
    await step("read localizations") {
        for l in try await list("/v1/gameCenterAchievements/\(achID)/localizations?limit=50") { locs[attrs(l)["locale"] as? String ?? ""] = l }
    }
    for (lang, locale) in locales.sorted(by: { $0.key > $1.key }) {
        let t = a[lang] as! JSON
        let fields: JSON = ["name": t["name"]!, "beforeEarnedDescription": t["before"]!, "afterEarnedDescription": t["after"]!]
        var locID = locs[locale].map(id)
        if dryRun { print("  \(locID == nil ? "+" : "~") \(locale)"); continue }
        if let locID {
            await step("update \(locale)") { try await call("PATCH", "/v1/gameCenterAchievementLocalizations/\(locID)",
                ["data": ["type": "gameCenterAchievementLocalizations", "id": locID, "attributes": fields]]) }
        } else {
            await step("add \(locale)") {
                var f = fields; f["locale"] = locale
                let r = try await call("POST", "/v1/gameCenterAchievementLocalizations", ["data": ["type": "gameCenterAchievementLocalizations",
                    "attributes": f, "relationships": rel("gameCenterAchievement", "gameCenterAchievements", achID)]])
                locID = (r["data"] as? JSON).map(id)
            }
        }
        guard let locID else { continue }
        await step("badge \(locale)") {
            let current = try? await call("GET", "/v1/gameCenterAchievementLocalizations/\(locID)/gameCenterAchievementImage")
            let state = ((current?["data"] as? JSON).map(attrs)?["assetDeliveryState"] as? JSON)?["state"] as? String
            if state == "COMPLETE" || state == "UPLOAD_COMPLETE" { return }
            try await upload(imagesURL.appendingPathComponent(vid + ".png"), type: "gameCenterAchievementImages",
                             relation: rel("gameCenterAchievementLocalization", "gameCenterAchievementLocalizations", locID))
            print("  ✓ \(locale) with badge")
        }
    }
}

// Leaderboards
print("")
let haveLB = Dictionary(try await list("/v1/gameCenterDetails/\(detailID)/gameCenterLeaderboards?limit=200").map { (attrs($0)["vendorIdentifier"] as? String ?? "", $0) },
                        uniquingKeysWith: { a, _ in a })
for b in leaderboards {
    let vid = b["id"] as! String
    print("• \(vid)  \((b["uk"] as! JSON)["name"]!)")
    var lbID = haveLB[vid].map(id)
    if lbID == nil {
        if dryRun { print("  + new leaderboard"); continue }
        await step("create") {
            let r = try await call("POST", "/v1/gameCenterLeaderboards", ["data": ["type": "gameCenterLeaderboards",
                "attributes": ["referenceName": (b["en"] as! JSON)["name"]!, "vendorIdentifier": vid, "defaultFormatter": "INTEGER",
                               "submissionType": "BEST_SCORE", "scoreSortType": "DESC"],
                "relationships": rel("gameCenterDetail", "gameCenterDetails", detailID)]])
            lbID = (r["data"] as? JSON).map(id)
        }
    }
    guard let lbID else { continue }
    var locs: [String: JSON] = [:]
    await step("read localizations") {
        for l in try await list("/v1/gameCenterLeaderboards/\(lbID)/localizations?limit=50") { locs[attrs(l)["locale"] as? String ?? ""] = l }
    }
    for (lang, locale) in locales.sorted(by: { $0.key > $1.key }) {
        let t = b[lang] as! JSON
        let fields: JSON = ["name": t["name"]!, "formatterSuffix": t["suffix"]!, "formatterSuffixSingular": t["suffixOne"]!]
        if dryRun { print("  \(locs[locale] == nil ? "+" : "~") \(locale)"); continue }
        if let l = locs[locale] {
            await step("update \(locale)") { try await call("PATCH", "/v1/gameCenterLeaderboardLocalizations/\(id(l))",
                ["data": ["type": "gameCenterLeaderboardLocalizations", "id": id(l), "attributes": fields]]) }
        } else {
            await step("add \(locale)") {
                var f = fields; f["locale"] = locale
                try await call("POST", "/v1/gameCenterLeaderboardLocalizations", ["data": ["type": "gameCenterLeaderboardLocalizations",
                    "attributes": f, "relationships": rel("gameCenterLeaderboard", "gameCenterLeaderboards", lbID)]])
            }
        }
    }
}

print(problems == 0 ? "\nDone. Everything is in App Store Connect." : "\nDone with \(problems) problem(s), shown with ✗ above. Running the script again retries them.")
exit(problems == 0 ? 0 : 1)
