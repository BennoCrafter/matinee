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
            let later = XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons.matching(starts("Not Now", "Später")).firstMatch
            if later.waitForExistence(timeout: 10) { later.tap() }
        }
        // On an iPad the tabs aren't a tab bar.
        XCTAssert(app.buttons["Start"].firstMatch.waitForExistence(timeout: 10))
    }

    private func tab(_ i: Int) -> XCUIElement {
        // Scrolled down, the bar shrinks to the current tab and the search.
        if app.tabBars.buttons.count < 4 { app.tabBars.buttons.firstMatch.tap(); Thread.sleep(forTimeInterval: 1) }
        return app.tabBars.buttons.element(boundBy: i)
    }

    private func starts(_ english: String, _ german: String) -> NSPredicate {
        NSPredicate(format: "label BEGINSWITH %@ OR label BEGINSWITH %@", english, german)
    }

    private func shot(_ name: String) {
        Thread.sleep(forTimeInterval: 1.2)
        guard let folder = environment["SHOTS"] else { return }
        let url = URL(filePath: folder).appending(path: name + ".png")
        XCTAssertNoThrow(try XCUIScreen.main.screenshot().pngRepresentation.write(to: url))
    }

    /// From the first start to signing in, against dev/fake_server.py. Needs an app without a server: `-server ""`.
    func testOnboarding() {
        app.terminate()
        app.launchArguments = ["-server", "", "-stayInApp", "YES", "-localNetworkAllowed", "NO"]
        app.launch()
        shot("80-welcome")
        app.buttons.matching(starts("Continue", "Weiter")).firstMatch.tap()
        XCTAssert(app.staticTexts.matching(starts("Allow local network", "Lokales Netzwerk erlauben")).firstMatch.waitForExistence(timeout: 5))
        shot("81-allow")
        // The search starts by itself once iOS allows it.
        app.buttons.matching(starts("Continue", "Weiter")).firstMatch.tap()
        shot("82-searching")
        Thread.sleep(forTimeInterval: 2)
        shot("82-searching-on")
        XCTAssert(app.buttons.matching(starts("Search again", "Noch mal suchen")).firstMatch.waitForExistence(timeout: 40))
        shot("83-found")
        let byHand = app.buttons.matching(starts("Enter address", "Adresse selbst")).firstMatch
        byHand.tap()
        let field = app.textFields.firstMatch
        field.typeText("127.0.0.1:1\n")
        Thread.sleep(forTimeInterval: 2)
        shot("84-nothing-there")
        field.tap()
        field.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: 12) + "127.0.0.1:8019\n")
        XCTAssert(app.secureTextFields.firstMatch.waitForExistence(timeout: 10))
        shot("85-sign-in")
        app.textFields.firstMatch.tap()
        app.typeText("Mia\n")
        app.typeText("wrong\n")
        XCTAssert(app.staticTexts.matching(starts("Wrong name", "Name oder")).firstMatch.waitForExistence(timeout: 5))
        shot("86-wrong")
        app.typeText("popcorn12\n")
        XCTAssert(app.tabBars.buttons.firstMatch.waitForExistence(timeout: 15))
    }

    func testChooseAgain() {
        let again = app.buttons.matching(starts("Suggest others", "Andere vorschlagen")).firstMatch
        app.swipeUp()
        shot("16-tonight")
        again.tap()
        shot("16-tonight-choosing")
        XCTAssert(app.staticTexts["Something calm for once"].waitForExistence(timeout: 10))
        shot("16-tonight-chosen")
        app.buttons.matching(starts("How these", "So wird")).firstMatch.tap()
        shot("16-tonight-how")
        app.swipeDown()
        app.buttons.matching(starts("Settings", "Einstellungen")).firstMatch.tap()
        app.buttons.matching(starts("AI", "KI")).firstMatch.tap()
        app.buttons.matching(starts("Chat and suggestions", "Chat und Vorschläge")).firstMatch.tap()
        shot("16-tonight-settings")
    }

    /// The sheet of an entry leads to the page of its title.
    func testEntryOpensTitle() {
        tab(2).tap()
        app.cells.buttons.matching(NSPredicate(format: "label CONTAINS 'Submarine'")).firstMatch.tap()
        let header = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Grandmother'")).element(boundBy: 0)
        XCTAssert(app.otherElements["Rating"].firstMatch.waitForExistence(timeout: 5))
        app.collectionViews.buttons.matching(NSPredicate(format: "label == \"Grandmother's Submarine\"")).firstMatch.tap()
        XCTAssert(app.staticTexts["Where to watch"].waitForExistence(timeout: 6) || header.exists)
        shot("87-title-from-entry")
        XCTAssertFalse(app.otherElements["Rating"].firstMatch.exists)
    }

    func testPosterSize() {
        tab(1).tap()
        let menu = app.buttons["Poster size"].firstMatch
        XCTAssert(menu.waitForExistence(timeout: 5))
        menu.tap()
        // The size of an earlier run is remembered.
        for _ in 0 ..< 5 where app.buttons["Smaller posters"].firstMatch.isEnabled { app.buttons["Smaller posters"].firstMatch.tap() }
        XCTAssertFalse(app.buttons["Smaller posters"].firstMatch.isEnabled)
        shot("65-size-menu")
        app.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.85)).tap()
        shot("66-small")
        let poster = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'The Quiet Harbour'")).firstMatch
        let small = poster.frame.width
        // On a poster: two fingers over the whole page would start on the bars.
        poster.pinch(withScale: 1.5, velocity: 1)
        Thread.sleep(forTimeInterval: 1)
        let large = poster.frame.width
        XCTAssertGreaterThan(large, small)
        shot("67-pinched")
        // In the middle size: a poster as wide as the screen would put a finger on the bars.
        menu.tap()
        app.buttons["Smaller posters"].firstMatch.tap()
        app.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.85)).tap()
        Thread.sleep(forTimeInterval: 1)
        let middle = poster.frame.width
        poster.pinch(withScale: 0.5, velocity: -1)
        Thread.sleep(forTimeInterval: 1)
        XCTAssertLessThan(poster.frame.width, middle)
        shot("68-back")
    }

    /// The same pages in a wide window, upright and sideways, for an iPad simulator.
    func testWide() {
        for (name, orientation) in [("portrait", UIDeviceOrientation.portrait), ("landscape", .landscapeLeft)] {
            XCUIDevice.shared.orientation = orientation
            Thread.sleep(forTimeInterval: 1.5)
            shot("90-start-\(name)")
            app.typeKey("j", modifierFlags: .command)
            shot("91-chat-\(name)")
            app.typeKey("j", modifierFlags: .command)
            app.buttons["Night Shift at the Observatory"].firstMatch.tap()
            shot("92-title-\(name)")
            app.swipeUp()
            shot("93-title-below-\(name)")
            app.typeKey("2", modifierFlags: .command)
            shot("94-lists-\(name)")
            app.typeKey("3", modifierFlags: .command)
            shot("95-diary-\(name)")
            app.cells.buttons.matching(NSPredicate(format: "label CONTAINS 'Submarine'")).firstMatch.tap()
            shot("96-entry-\(name)")
            app.buttons["Done"].firstMatch.tap()
            app.typeKey("k", modifierFlags: .command)
            Thread.sleep(forTimeInterval: 1)
            shot("97-cmd-k-\(name)")
            app.typeText("the")
            shot("97-search-\(name)")
            app.typeKey("1", modifierFlags: .command)
            Thread.sleep(forTimeInterval: 1)
            if app.buttons["BackButton"].firstMatch.exists { app.buttons["BackButton"].firstMatch.tap() }
            app.buttons["Settings"].firstMatch.tap()
            shot("98-settings-\(name)")
            app.buttons["Done"].firstMatch.tap()
        }
        XCUIDevice.shared.orientation = .portrait
    }

    /// Drags the window's corner until the app is as narrow as a phone.
    func testNarrowWindow() {
        let corner = app.windows.firstMatch.coordinate(withNormalizedOffset: .init(dx: 1, dy: 1)).withOffset(.init(dx: -6, dy: -6))
        corner.press(forDuration: 0.3, thenDragTo: app.windows.firstMatch.coordinate(withNormalizedOffset: .init(dx: 0.48, dy: 0.95)))
        shot("99-narrow-start")
        app.buttons["Ask matinee"].firstMatch.tap()
        shot("99-narrow-chat")
        app.buttons["Done"].firstMatch.tap()
        app.buttons["Night Shift at the Observatory"].firstMatch.tap()
        shot("99-narrow-title")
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
        shot("06-lists")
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
        app.swipeUp()
        app.buttons.matching(starts("How I searched", "So habe ich")).firstMatch.tap()
        app.swipeUp()
        shot("12-chat-steps")
        app.swipeDown()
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
        let heading = app.staticTexts.matching(starts("Where to watch", "Wo es läuft")).firstMatch
        XCTAssert(heading.waitForExistence(timeout: 20))
        let more = app.buttons.matching(NSPredicate(format: "label ENDSWITH ' more' OR label ENDSWITH ' weitere'")).firstMatch
        for _ in 0 ..< 3 where !more.isHittable { app.swipeUp(velocity: .slow) }
        shot("60-offers")
        if more.exists { more.tap() }
        shot("61-offers-all")
        let offers = app.buttons.matching(NSPredicate(format: "label CONTAINS ' at ' OR label CONTAINS ' on ' OR label CONTAINS 'subscribe' OR label CONTAINS 'magpie' OR label CONTAINS ' bei ' OR label CONTAINS 'Abo'"))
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
            ("Appearance", "45-appearance"), ("Diary", "46-diary"), ("Streaming", "43-streaming"), ("AI", "51-ai"),
            ("Notifications", "46-notifications"), ("Account", "46-account"), ("People", "50-people"), ("Plugins", "49-plugins"),
        ] {
            let row = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", label)).firstMatch
            for _ in 0 ..< 5 where !(row.exists && row.isHittable && row.frame.maxY < app.frame.maxY - 90) { app.swipeUp(velocity: .slow) }
            row.tap()
            shot(name)
            let inside = ["Appearance": ["Theme", "Title page"], "Diary": ["Moods", "Import from Letterboxd"], "AI": ["Chat and suggestions", "Access for Claude"], "Streaming": ["Streaming services", "Where to look first"]][label] ?? []
            for sub in inside {
                app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", sub)).firstMatch.tap()
                shot(name + "-" + sub.replacing(" ", with: "-"))
                app.navigationBars.buttons.firstMatch.tap()
                Thread.sleep(forTimeInterval: 0.6)
            }
            app.navigationBars.buttons.firstMatch.tap()
            Thread.sleep(forTimeInterval: 0.6)
        }
    }

    func testLanguageModel() {
        func row(_ label: String) -> XCUIElement { app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", label)).firstMatch }
        app.navigationBars.buttons.firstMatch.tap()
        row("AI").tap()
        shot("51-model")
        row("Test it").tap()
        Thread.sleep(forTimeInterval: 2)
        shot("52-model-tested")
        row("Add a provider").tap()
        shot("53-provider")
        row("Nimbus AI").tap()
        XCTAssertFalse(row("Connect").isEnabled)
        let key = app.secureTextFields.firstMatch
        key.tap()
        key.typeText("wrong")
        app.swipeUp()
        shot("54-company")
        row("Connect").tap()
        Thread.sleep(forTimeInterval: 1)
        shot("55-refused")
        app.secureTextFields.firstMatch.tap()
        app.secureTextFields.firstMatch.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: 5) + "right")
        app.swipeUp()
        row("Connect").tap()
        XCTAssert(app.navigationBars["AI"].waitForExistence(timeout: 5))
        row("Suggestions").tap()
        XCTAssert(row("caramel:4b").waitForExistence(timeout: 5))
        row("caramel:4b").tap()
        shot("56-models")
        app.buttons["Save"].firstMatch.tap()
        XCTAssert(app.navigationBars["AI"].waitForExistence(timeout: 5))
        Thread.sleep(forTimeInterval: 1)
        XCTAssert(row("Suggestions, caramel:4b").exists)
        shot("57-saved")
    }

    /// The button says what it does, the line says what is: they swap when a film is logged.
    func testLogAndSeen() {
        tab(3).tap()
        app.searchFields.firstMatch.typeText("The Quiet Harbour\n")
        app.cells.firstMatch.staticTexts.firstMatch.tap()
        let log = app.buttons.matching(NSPredicate(format: "label IN {'Log', 'Eintragen'}")).firstMatch
        XCTAssert(log.waitForExistence(timeout: 5))
        let seen = app.descendants(matching: .any)["seen"].firstMatch
        XCTAssertFalse(seen.exists)
        shot("15-unseen")
        log.tap()
        let done = app.buttons["Done"].firstMatch
        XCTAssert(done.waitForExistence(timeout: 5))
        done.tap()
        XCTAssert(seen.waitForExistence(timeout: 5))
        XCTAssert(app.buttons.matching(starts("Log again", "Nochmal eintragen")).firstMatch.exists)
        shot("16-seen")
        app.buttons.matching(starts("Log again", "Nochmal eintragen")).firstMatch.tap()
        XCTAssert(done.waitForExistence(timeout: 5))
        done.tap()
        shot("17-twice")
        XCTAssert(seen.label.contains("2"))
    }

    /// A show and a season as a whole, by menu, by button and by stars.
    func testWholeShow() {
        app.typeKey("k", modifierFlags: .command)
        XCTAssert(app.searchFields.firstMatch.waitForExistence(timeout: 5))
        Thread.sleep(forTimeInterval: 1)
        app.typeText("night shift\n")
        app.cells.firstMatch.staticTexts.firstMatch.tap()
        let menu = app.buttons.matching(starts("More to log", "Mehr eintragen")).firstMatch
        XCTAssert(menu.waitForExistence(timeout: 5))
        shot("80-show")
        menu.tap()
        shot("81-menu")
        app.buttons.matching(starts("Log the whole show", "Ganze Serie eintragen")).firstMatch.tap()
        XCTAssert(app.buttons.matching(starts("Mark all", "Alle markieren")).firstMatch.waitForExistence(timeout: 4))
        shot("82-all-episodes")
        app.buttons.matching(starts("Only the entry", "Nur den Eintrag")).firstMatch.tap()
        let done = app.buttons.matching(starts("Done", "Fertig")).firstMatch
        XCTAssert(done.waitForExistence(timeout: 5))
        shot("83-entry-show")
        done.tap()
        let season = app.buttons.matching(starts("Log season 2", "Staffel 2 eintragen")).firstMatch
        for _ in 0 ..< 6 where !(season.exists && season.isHittable) { app.swipeUp(velocity: .slow) }
        let stars = app.otherElements.matching(starts("Rating", "Bewertung")).firstMatch
        XCTAssert(stars.waitForExistence(timeout: 4))
        stars.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5)).tap()
        let offer = app.buttons.matching(starts("Add a mood or note", "Stimmung oder Notiz")).firstMatch
        XCTAssert(offer.waitForExistence(timeout: 6))
        shot("84-season-rated")
        offer.tap()
        XCTAssert(done.waitForExistence(timeout: 5))
        shot("85-entry-season")
        done.tap()
        XCTAssert(season.waitForExistence(timeout: 5))
        season.tap()
        app.buttons.matching(starts("Mark all", "Alle markieren")).firstMatch.tap()
        XCTAssert(done.waitForExistence(timeout: 5))
        done.tap()
        XCTAssertFalse(menu.waitForExistence(timeout: 2), "nothing left to see")
        let seen = app.descendants(matching: .any)["seen"].firstMatch
        // One swipe too many at the top closes the page.
        for _ in 0 ..< 8 where !(seen.exists && seen.isHittable) { app.swipeDown(velocity: .slow) }
        XCTAssert(seen.isHittable)
        shot("86-all-seen")
        app.typeKey("3", modifierFlags: .command)
        shot("87-diary")
    }

    /// The last episode of a season asks once whether to rate the season too.
    func testSeasonFinished() {
        app.typeKey("k", modifierFlags: .command)
        XCTAssert(app.searchFields.firstMatch.waitForExistence(timeout: 5))
        Thread.sleep(forTimeInterval: 1)
        app.typeText("undertow\n")
        app.staticTexts["Undertow"].firstMatch.tap()
        let last = app.buttons.matching(NSPredicate(format: "label IN {'Log episode 6', 'Folge 6 eintragen'}")).firstMatch
        for _ in 0 ..< 5 where !(last.exists && last.isHittable) { app.swipeUp(velocity: .slow) }
        last.tap()
        app.buttons.matching(starts("All up to here", "Alle bis hier")).firstMatch.tap()
        let offer = app.buttons.matching(starts("Season finished", "Staffel zu Ende")).firstMatch
        XCTAssert(offer.waitForExistence(timeout: 6))
        shot("70-season-finished")
        offer.tap()
        shot("71-season-stars")
        app.otherElements.matching(starts("Rating", "Bewertung")).element(boundBy: 1).coordinate(withNormalizedOffset: .init(dx: 0.68, dy: 0.5)).tap()
        Thread.sleep(forTimeInterval: 1)
        app.buttons.matching(starts("Done", "Fertig")).firstMatch.tap()
        app.typeKey("3", modifierFlags: .command)
        shot("72-diary")
    }

    /// Never plays anything: the page shows the address it would load, see LinkGuard.
    func testTrailer() {
        tab(3).tap()
        app.searchFields.firstMatch.typeText("The Quiet Harbour\n")
        app.cells.firstMatch.staticTexts.firstMatch.tap()
        app.buttons["Trailer"].firstMatch.tap()
        let address = app.staticTexts["trailer"]
        XCTAssert(address.waitForExistence(timeout: 5))
        XCTAssertEqual(address.label, "https://www.youtube-nocookie.com/embed/invented-id?autoplay=1&playsinline=1&rel=0")
        shot("18-trailer")
        XCUIDevice.shared.orientation = .landscapeLeft
        Thread.sleep(forTimeInterval: 1)
        XCTAssertGreaterThan(app.frame.width, app.frame.height)
        shot("19-trailer-landscape")
        app.buttons.matching(starts("Open in YouTube", "In YouTube")).firstMatch.tap()
        app.buttons.matching(starts("Close", "Schließen")).firstMatch.tap()
        Thread.sleep(forTimeInterval: 1.5)
        XCTAssertGreaterThan(app.frame.height, app.frame.width)
        XCUIDevice.shared.orientation = .portrait
        XCTAssertEqual(app.staticTexts["link"].label, "https://www.youtube.com/watch?v=invented-id")
        shot("19-trailer-closed")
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
        app.buttons["Streaming"].firstMatch.tap()
        Thread.sleep(forTimeInterval: 0.6)
        for page in [("Streaming services", "Streamingdienste"), ("Where to look first", "Wo zuerst")] {
            app.buttons.matching(starts(page.0, page.1)).firstMatch.tap()
            Thread.sleep(forTimeInterval: 1.5)
            flip(14)
            shot("70-" + page.1)
            app.navigationBars.buttons.firstMatch.tap()
            Thread.sleep(forTimeInterval: 0.6)
        }
        app.navigationBars.buttons.firstMatch.tap()
        Thread.sleep(forTimeInterval: 0.6)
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
