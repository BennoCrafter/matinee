import XCTest

/// Walks through the app against dev/fake_server.py and takes a picture of every page:
///
///     python3 ios/dev/fake_server.py 8019 &
///     TEST_RUNNER_SHOTS=/tmp/shots xcodebuild test -project ios/Matinee.xcodeproj -scheme MatineeUITests -destination …
@MainActor
final class Tour: XCTestCase {
    private let app = XCUIApplication()
    private let environment = ProcessInfo.processInfo.environment

    override func setUp() async throws {
        continueAfterFailure = true
        app.launchArguments = ["-server", environment["SERVER"] ?? "http://127.0.0.1:8019", "-stayInApp", "YES"]
        app.launch()
        if app.secureTextFields.firstMatch.waitForExistence(timeout: 4) {
            let name = app.textFields.firstMatch
            shot("00-sign-in")
            name.tap()
            name.typeText((environment["NAME"] ?? "Mia") + "\n")
            app.typeText((environment["PASSWORD"] ?? "popcorn12") + "\n")
            // The system offers to save the password.
            let later = XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons["Not Now"]
            if later.waitForExistence(timeout: 3) { later.tap() }
        }
        XCTAssert(app.tabBars.buttons.firstMatch.waitForExistence(timeout: 10))
    }

    private func tab(_ i: Int) -> XCUIElement {
        // Scrolled down, the bar shrinks to the current tab and the search.
        if app.tabBars.buttons.count < 4 { app.tabBars.buttons.firstMatch.tap(); Thread.sleep(forTimeInterval: 1) }
        return app.tabBars.buttons.element(boundBy: i)
    }

    private func shot(_ name: String) {
        Thread.sleep(forTimeInterval: 1.2)
        guard let folder = environment["SHOTS"] else { return }
        let url = URL(filePath: folder).appending(path: name + ".png")
        XCTAssertNoThrow(try XCUIScreen.main.screenshot().pngRepresentation.write(to: url))
    }

    func testPages() {
        shot("01-start")
        app.swipeUp()
        shot("02-start-below")
        app.swipeDown()
        app.navigationBars.buttons.firstMatch.tap()
        shot("02-settings")
        app.navigationBars.buttons.firstMatch.tap()

        app.scrollViews.firstMatch.scrollViews.firstMatch.buttons.firstMatch.tap()
        shot("03-show")
        app.swipeUp()
        shot("04-show-below")
        app.swipeUp()
        shot("05-show-bottom")
        app.navigationBars.buttons.firstMatch.tap()

        app.swipeDown()
        tab(1).tap()
        shot("06-watchlist")
        tab(2).tap()
        shot("07-diary")
        app.segmentedControls.buttons.element(boundBy: 1).tap()
        shot("08-calendar")

        tab(3).tap()
        app.searchFields.firstMatch.typeText("the")
        shot("09-search")
    }

    func testChat() {
        app.buttons["Ask matinee"].firstMatch.tap()
        shot("10-chat-empty")
        let question = app.descendants(matching: .any).matching(NSPredicate(format: "placeholderValue == 'Your question'")).firstMatch
        question.tap()
        question.typeText("Something odd")
        app.buttons["Send"].tap()
        shot("11-chat-asking")
        let other = app.buttons["Log Eleven Minutes to Midnight"]
        XCTAssert(other.waitForExistence(timeout: 15))
        shot("12-chat-answer")
        other.tap()
        XCTAssert(app.otherElements["Rating"].firstMatch.waitForExistence(timeout: 5))
        shot("13-chat-entry")
        app.buttons["Done"].firstMatch.tap()
        XCTAssert(app.buttons["Eleven Minutes to Midnight: seen"].waitForExistence(timeout: 5))
        question.tap()
        question.typeText("fail")
        app.buttons["Send"].tap()
        XCTAssert(app.buttons["Try again"].waitForExistence(timeout: 15))
        shot("14-chat-failed")
        app.buttons["New chat"].tap()
        XCTAssert(app.buttons["Try again"].waitForNonExistence(timeout: 3))
    }

    /// Taps every offer of a title. The app only records the links, see LinkGuard.
    func testOffers() {
        tab(3).tap()
        app.searchFields.firstMatch.typeText((environment["TITLE"] ?? "The Quiet Harbour") + "\n")
        app.cells.firstMatch.staticTexts.firstMatch.tap()
        let heading = app.staticTexts["Where to watch"]
        XCTAssert(heading.waitForExistence(timeout: 20))
        let more = app.buttons.matching(NSPredicate(format: "label ENDSWITH ' more'")).firstMatch
        for _ in 0 ..< 3 where !more.isHittable { app.swipeUp(velocity: .slow) }
        shot("60-offers")
        if more.exists { more.tap() }
        shot("61-offers-all")
        let offers = app.buttons.matching(NSPredicate(format: "label CONTAINS ' at ' OR label CONTAINS ' on ' OR label CONTAINS 'subscribe' OR label CONTAINS 'magpie'"))
        for i in 0 ..< offers.count {
            let offer = offers.element(boundBy: i)
            for _ in 0 ..< 3 where !offer.isHittable { app.swipeUp(velocity: .slow) }
            guard offer.isHittable else { continue }
            offer.tap()
            print("OFFER", offer.label.replacing("\n", with: " "), "->", app.staticTexts["link"].label)
        }
        XCTAssertEqual(app.state, .runningForeground)
    }

    func testLogging() {
        let check = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Log S'")).firstMatch
        XCTAssert(check.waitForExistence(timeout: 5))
        check.tap()
        let rating = app.otherElements["Rating"].firstMatch
        XCTAssert(rating.waitForExistence(timeout: 5))
        shot("20-entry")
        rating.coordinate(withNormalizedOffset: .init(dx: 0.68, dy: 0.5)).tap()
        app.buttons["Thrilling"].tap()
        shot("21-entry-rated")
        app.swipeUp()
        shot("22-entry-more")
        app.buttons["Done"].firstMatch.tap()
        XCTAssert(rating.waitForNonExistence(timeout: 5))
        shot("23-start-after")
    }

    func testEpisodeQuestions() {
        tab(3).tap()
        app.searchFields.firstMatch.typeText("undertow\n")
        app.staticTexts["Undertow"].firstMatch.tap()
        let later = app.buttons["Log episode 6"]
        for _ in 0 ..< 4 where !(later.exists && later.isHittable) { app.swipeUp(velocity: .slow) }
        later.tap()
        XCTAssert(app.buttons["All up to here"].waitForExistence(timeout: 4))
        shot("30-earlier")
        app.buttons["All up to here"].tap()
        let rating = app.otherElements["Rating"].firstMatch
        XCTAssert(rating.waitForExistence(timeout: 5))
        rating.coordinate(withNormalizedOffset: .init(dx: 0.68, dy: 0.5)).tap()
        app.buttons["Done"].firstMatch.tap()
        let seen = app.buttons["Mark episode 6 as unseen"]
        XCTAssert(seen.waitForExistence(timeout: 5))
        XCTAssert(app.buttons["Mark episode 4 as unseen"].exists)
        Thread.sleep(forTimeInterval: 1)
        seen.tap()
        XCTAssert(app.buttons["Mark as unseen and delete"].waitForExistence(timeout: 4))
        shot("31-unseen")
        app.buttons["Mark as unseen and delete"].tap()
        XCTAssert(later.waitForExistence(timeout: 5))
    }

    func testSettings() {
        app.navigationBars.buttons.firstMatch.tap()
        shot("40-settings")
        app.swipeUp()
        shot("41-settings-below")
        app.swipeUp()
        shot("42-settings-bottom")
        app.swipeDown(); app.swipeDown()
        for (label, name) in [
            ("Streaming services", "43-services"), ("Where to look first", "44-sources"), ("Colour", "45-colour"), ("Moods", "46-moods"),
            ("Import from Letterboxd", "47-import"), ("Access for Claude", "48-tokens"), ("Plugins", "49-plugins"), ("People", "50-people"),
        ] {
            let row = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", label)).firstMatch
            for _ in 0 ..< 5 where !(row.exists && row.isHittable && row.frame.maxY < app.frame.maxY - 90) { app.swipeUp(velocity: .slow) }
            row.tap()
            shot(name)
            app.navigationBars.buttons.firstMatch.tap()
            Thread.sleep(forTimeInterval: 0.6)
        }
    }

    /// Flips every source and the first services on and off again and opens every plugin. Leaves everything as it was.
    func testSwitches() {
        app.navigationBars.buttons.firstMatch.tap()
        func flip(_ count: Int) {
            for i in 0 ..< count {
                let toggle = app.switches.element(boundBy: i)
                guard toggle.exists, toggle.isHittable, toggle.isEnabled else { continue }
                for _ in 0 ..< 2 {
                    toggle.coordinate(withNormalizedOffset: .init(dx: 0.92, dy: 0.5)).tap()
                    Thread.sleep(forTimeInterval: 0.7)
                }
                XCTAssertEqual(app.state, .runningForeground, "switch \(i)")
            }
        }
        for page in ["Streaming services", "Where to look first"] {
            app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", page)).firstMatch.tap()
            Thread.sleep(forTimeInterval: 1.5)
            flip(14)
            shot("70-" + page)
            app.navigationBars.buttons.firstMatch.tap()
            Thread.sleep(forTimeInterval: 0.6)
        }
        let plugins = app.buttons["Plugins"].firstMatch
        for _ in 0 ..< 8 where !(plugins.exists && plugins.isHittable && plugins.frame.maxY < app.frame.maxY - 90) { app.swipeUp(velocity: .slow) }
        plugins.tap()
        Thread.sleep(forTimeInterval: 1.5)
        shot("71-plugins")
        for i in 0 ..< app.cells.count {
            let row = app.cells.element(boundBy: i)
            guard row.exists, row.isHittable else { continue }
            row.tap()
            shot("72-plugin-\(i)")
            XCTAssertEqual(app.state, .runningForeground, "plugin \(i)")
            if !app.navigationBars["Plugins"].exists { app.navigationBars.buttons.firstMatch.tap() }
            Thread.sleep(forTimeInterval: 0.6)
        }
    }

    func testAccessibility() throws {
        for i in 0 ..< 3 {
            tab(i).tap()
            Thread.sleep(forTimeInterval: 1.5)
            // Not contrast: it trips over text behind the glass tab bar. the palette test checks the colours. Clipping is judged by eye.
            try app.performAccessibilityAudit(for: [.hitRegion, .sufficientElementDescription, .trait])
        }
    }
}
