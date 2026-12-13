#import <AppKit/AppKit.h>
#import <Carbon/Carbon.h>

// Delegate that hides the window instead of closing it
@interface OverlayWindowDelegate : NSObject <NSWindowDelegate>
@property (nonatomic, weak) id originalDelegate;
@end

// Callback invoked from native back into bun whenever the overlay window
// becomes key (firstResponder ready). Bun registers this via
// `setWindowShowCallback` — the mainview uses it to focus the search input
// and refresh the Claude session list without depending on webview-side
// visibility events.
typedef void (*WindowShowCallback)(void);
static WindowShowCallback windowShowCallback = NULL;
static BOOL choosingProjectDirectory = NO;

// Keep the overlay visible when its own directory sheet takes keyboard focus.
// Copy the result because Bun delivers the callback on another thread.
typedef void (*ProjectDirectoryCallback)(char *);
void chooseProjectDirectory(void *nsWindowPtr, const char *start, ProjectDirectoryCallback callback) {
    NSWindow *window = (__bridge NSWindow *)nsWindowPtr;
    NSString *directory = [NSString stringWithUTF8String:start];
    dispatch_async(dispatch_get_main_queue(), ^{
        if (!window.isVisible || choosingProjectDirectory || window.attachedSheet) {
            callback(NULL);
            return;
        }
        choosingProjectDirectory = YES;
        NSOpenPanel *panel = [NSOpenPanel openPanel];
        panel.directoryURL = [NSURL fileURLWithPath:directory isDirectory:YES];
        panel.canChooseFiles = NO;
        panel.canChooseDirectories = YES;
        panel.canCreateDirectories = YES;
        panel.allowsMultipleSelection = NO;
        panel.prompt = @"Escolher pasta";
        [panel beginSheetModalForWindow:window completionHandler:^(NSModalResponse response) {
            const char *path = response == NSModalResponseOK ? panel.URL.fileSystemRepresentation : NULL;
            choosingProjectDirectory = NO;
            callback(path ? strdup(path) : NULL);
        }];
    });
}

void freeProjectDirectory(char *path) {
    free(path);
}

static void hideOverlay(NSWindow *window) {
    // End WebKit's text-input session before orderOut, otherwise a focused
    // input can leave a stale compositor layer on screen.
    [window makeFirstResponder:nil];
    [window setAlphaValue:0.0];
    [window orderOut:nil];
}

void hideWindowOverlay(void *nsWindowPtr) {
    NSWindow *window = (__bridge NSWindow *)nsWindowPtr;
    dispatch_async(dispatch_get_main_queue(), ^{
        if (!choosingProjectDirectory && window.isVisible) hideOverlay(window);
    });
}

@implementation OverlayWindowDelegate

- (BOOL)windowShouldClose:(NSWindow *)sender {
    // Hide the window instead of closing
    [sender makeFirstResponder:nil];
    [sender orderOut:nil];
    return NO;
}

- (void)windowDidResignKey:(NSNotification *)notification {
    if (choosingProjectDirectory) return;
    NSWindow *window = notification.object;
    NSLog(@"[Delegate] windowDidResignKey. before isVisible=%d alpha=%.2f firstResp=%@", [window isVisible], [window alphaValue], NSStringFromClass([[window firstResponder] class]));
    hideOverlay(window);
    NSLog(@"[Delegate] windowDidResignKey. after  isVisible=%d alpha=%.2f", [window isVisible], [window alphaValue]);
}

- (void)windowDidBecomeKey:(NSNotification *)notification {
    NSLog(@"[Delegate] windowDidBecomeKey");
    if (!choosingProjectDirectory && windowShowCallback) {
        windowShowCallback();
    }
    if ([self.originalDelegate respondsToSelector:@selector(windowDidBecomeKey:)]) {
        [self.originalDelegate windowDidBecomeKey:notification];
    }
}

// Forward any other delegate methods to the original delegate
- (BOOL)respondsToSelector:(SEL)aSelector {
    if (aSelector == @selector(windowShouldClose:)) return YES;
    if (aSelector == @selector(windowDidResignKey:)) return YES;
    if (aSelector == @selector(windowDidBecomeKey:)) return YES;
    if (self.originalDelegate && [self.originalDelegate respondsToSelector:aSelector]) return YES;
    return [super respondsToSelector:aSelector];
}

- (id)forwardingTargetForSelector:(SEL)aSelector {
    if (self.originalDelegate && [self.originalDelegate respondsToSelector:aSelector]) {
        return self.originalDelegate;
    }
    return [super forwardingTargetForSelector:aSelector];
}

@end

static OverlayWindowDelegate *overlayDelegate = nil;
static NSWindow *registeredWindow = nil;
static EventHotKeyRef hotKeyRef = NULL;
static EventHandlerRef hotKeyHandlerRef = NULL;

// Carbon hotkeys can multi-fire under certain WKWebView + window-level
// configurations — observed in production as 10+ fires within ~50ms for a
// single physical keypress, sending the window into a show/hide pingpong.
// 200ms is below typical human double-tap (~300ms) but well above any
// observed repeat burst.
static const NSTimeInterval HOTKEY_DEBOUNCE_S = 0.20;
static NSTimeInterval lastHotkeyAt = 0;

// Forward declaration
void makeWindowOverlay(void *nsWindowPtr);

static OSStatus hotkeyHandler(EventHandlerCallRef nextHandler, EventRef event, void *userData) {
    (void)nextHandler;
    (void)event;
    (void)userData;
    if (choosingProjectDirectory) return noErr;
    NSTimeInterval now = [NSDate timeIntervalSinceReferenceDate];
    NSTimeInterval elapsed = now - lastHotkeyAt;
    if (elapsed < HOTKEY_DEBOUNCE_S) {
        NSLog(@"[Hotkey] debounced (elapsed=%.0fms)", elapsed * 1000);
        return noErr;
    }
    lastHotkeyAt = now;
    if (registeredWindow) {
        BOOL visible = [registeredWindow isVisible];
        BOOL key = [registeredWindow isKeyWindow];
        NSLog(@"[Hotkey] fired. isVisible=%d isKey=%d", visible, key);
        if (visible) {
            NSLog(@"[Hotkey] -> hide path");
            hideWindowOverlay((__bridge void *)registeredWindow);
        } else {
            NSLog(@"[Hotkey] -> show path");
            // windowShowCallback is invoked from windowDidBecomeKey: in the
            // delegate, after the WKWebView is firstResponder — the only
            // point where DOM .focus() in the renderer actually takes effect.
            makeWindowOverlay((__bridge void *)registeredWindow);
        }
    }
    return noErr;
}

void setWindowShowCallback(void *cb) {
    windowShowCallback = (WindowShowCallback)cb;
}

void makeWindowOverlay(void *nsWindowPtr) {
    if (!nsWindowPtr) return;
    NSWindow *window = (__bridge NSWindow *)nsWindowPtr;
    dispatch_async(dispatch_get_main_queue(), ^{
        // Install or re-install delegate to intercept close
        if (window.delegate != overlayDelegate) {
            if (!overlayDelegate) {
                overlayDelegate = [[OverlayWindowDelegate alloc] init];
            }
            overlayDelegate.originalDelegate = window.delegate;
            window.delegate = overlayDelegate;
        }

        [window setOpaque:NO];
        [window setBackgroundColor:NSColor.clearColor];
        [window setCollectionBehavior:
            NSWindowCollectionBehaviorMoveToActiveSpace |
            NSWindowCollectionBehaviorFullScreenAuxiliary];
        [window setLevel:NSStatusWindowLevel];

        // Center window on the screen under the pointer, falling back to main.
        NSScreen *screen = nil;
        NSPoint mouse = [NSEvent mouseLocation];
        for (NSScreen *candidate in [NSScreen screens]) {
            if (NSPointInRect(mouse, [candidate frame])) {
                screen = candidate;
                break;
            }
        }
        if (!screen) {
            screen = [NSScreen mainScreen];
        }
        if (screen) {
            NSRect screenFrame = [screen visibleFrame];
            NSRect windowFrame = [window frame];
            CGFloat x = NSMidX(screenFrame) - windowFrame.size.width / 2;
            CGFloat y = NSMidY(screenFrame) - windowFrame.size.height / 2;
            [window setFrameOrigin:NSMakePoint(x, y)];
        }

        // makeKeyAndOrderFront: (not orderFrontRegardless) is required: in
        // the hotkey-hide → hotkey-show path the app stays `active` the whole
        // time, so [NSApp activateIgnoringOtherApps:] is a no-op and
        // orderFrontRegardless leaves the window visible-but-not-key.
        // setAlphaValue restores visibility after the hide path zeroed it
        // out — a defense against the WKWebView/StatusWindowLevel quirk
        // where orderOut leaves a stale visual on screen until the next
        // event drains the run loop.
        [window setAlphaValue:1.0];
        [NSApp activateIgnoringOtherApps:YES];
        [window makeKeyAndOrderFront:nil];
        // windowShowCallback fires from windowDidBecomeKey: in the delegate —
        // the only point where the WKWebView is firstResponder and DOM
        // .focus() actually takes effect.
    });
}


int registerHotkey(void *nsWindowPtr, UInt32 mask) {
    if (!nsWindowPtr) return paramErr;
    registeredWindow = (__bridge NSWindow *)nsWindowPtr;

    static UInt32 activeMask = 0;
    static UInt32 registration = 0;
    if (hotKeyRef && activeMask == mask) return noErr;
    if (mask > 15 || __builtin_popcount(mask) != 2) return paramErr;

    if (!hotKeyHandlerRef) {
        EventTypeSpec eventType = { kEventClassKeyboard, kEventHotKeyPressed };
        OSStatus handlerStatus = InstallApplicationEventHandler(&hotkeyHandler, 1, &eventType, NULL, &hotKeyHandlerRef);
        if (handlerStatus != noErr) {
            NSLog(@"[Hotkey] Failed to install hotkey handler: %d", (int)handlerStatus);
            return (int)handlerStatus;
        }
    }

    // Acquire the replacement before releasing the working shortcut.
    EventHotKeyID hotKeyID = { 'Alph', ++registration };
    UInt32 modifiers = ((mask & 1) ? cmdKey : 0) |
                       ((mask & 2) ? shiftKey : 0) |
                       ((mask & 4) ? optionKey : 0) |
                       ((mask & 8) ? controlKey : 0);
    EventHotKeyRef replacement = NULL;
    OSStatus status = RegisterEventHotKey(kVK_Space, modifiers, hotKeyID,
                                          GetApplicationEventTarget(), 0, &replacement);
    if (status != noErr) return (int)status;
    if (hotKeyRef) {
        status = UnregisterEventHotKey(hotKeyRef);
        if (status != noErr) {
            UnregisterEventHotKey(replacement);
            return (int)status;
        }
    }
    hotKeyRef = replacement;
    activeMask = mask;
    return noErr;
}

int isMainWindowVisible(void) {
    if (!registeredWindow) return 0;
    return [registeredWindow isVisible] ? 1 : 0;
}

void unregisterHotkey(void) {
    if (hotKeyRef) {
        UnregisterEventHotKey(hotKeyRef);
        hotKeyRef = NULL;
    }
    if (hotKeyHandlerRef) {
        RemoveEventHandler(hotKeyHandlerRef);
        hotKeyHandlerRef = NULL;
    }
    registeredWindow = nil;
    windowShowCallback = NULL;
}

// Override the NSStatusItem length to control the menu bar slot width.
// Electrobun's `width`/`height` only resize the rendered image — the slot length
// is independent and defaults to a value Electrobun chooses. We accept the FFI
// pointer Electrobun returns from createTray (a wrapper around NSStatusItem)
// and walk to the NSStatusItem via either direct cast or a `statusItem` getter.
// Electrobun 2 exposes trays by numeric id only. Its status item buttons
// target a StatusItemTarget that carries `trayId` and `statusItem`, so find
// the button whose target matches and resize that item.
static NSStatusItem *statusItemInView(NSView *view, NSUInteger trayId) {
    if ([view isKindOfClass:[NSControl class]]) {
        id target = [(NSControl *)view target];
        if ([target respondsToSelector:@selector(trayId)] &&
            [target respondsToSelector:@selector(statusItem)] &&
            [[target valueForKey:@"trayId"] unsignedIntegerValue] == trayId) {
            id item = [target valueForKey:@"statusItem"];
            if ([item isKindOfClass:[NSStatusItem class]]) return item;
        }
    }
    for (NSView *child in view.subviews) {
        NSStatusItem *item = statusItemInView(child, trayId);
        if (item) return item;
    }
    return nil;
}

void setTrayLength(uint32_t trayId, double length) {
    if (!trayId) return;
    dispatch_async(dispatch_get_main_queue(), ^{
        for (NSWindow *window in [NSApp windows]) {
            NSView *root = window.contentView.superview ?: window.contentView;
            NSStatusItem *item = statusItemInView(root, trayId);
            if (item) {
                [item setLength:length];
                return;
            }
        }
        NSLog(@"[Tray] setTrayLength: no status item for tray %u", trayId);
    });
}

void quitApp(void) {
    dispatch_async(dispatch_get_main_queue(), ^{
        unregisterHotkey();
        [NSApp terminate:nil];
    });
}

// MCP credentials stay in the app's Keychain service. No subprocess/argv or log
// carries secret data. The caller owns buffers and receives only bounded status.
#import <Security/Security.h>
#include <string.h>

// Rename metadata in place, retaining the secret and its access controls.
// A newer credential wins on collision. Explicit deletion removes both names
// so a later lookup cannot bring an old credential back.
int32_t migrateCredential(const char *suffix, const char *account, const char *previous, int32_t deleting) {
    @autoreleasepool {
        NSString *kind = [NSString stringWithUTF8String:suffix];
        NSString *name = [NSString stringWithUTF8String:account];
        NSString *oldName = [NSString stringWithUTF8String:previous];
        if (!kind.length || !name.length || !oldName.length) return -2;
        NSString *service = [@"com.aleph.app." stringByAppendingString:kind];
        NSDictionary *query = @{
            (__bridge id)kSecClass: (__bridge id)kSecClassGenericPassword,
            (__bridge id)kSecAttrService: [@"com.ptolomeu.app." stringByAppendingString:kind],
            (__bridge id)kSecAttrAccount: oldName
        };
        NSDictionary *changes = @{
            (__bridge id)kSecAttrService: service,
            (__bridge id)kSecAttrLabel: service,
            (__bridge id)kSecAttrAccount: name
        };
        OSStatus status = deleting ? SecItemDelete((__bridge CFDictionaryRef)query)
            : SecItemUpdate((__bridge CFDictionaryRef)query, (__bridge CFDictionaryRef)changes);
        return status == errSecSuccess || status == errSecItemNotFound ||
            (!deleting && status == errSecDuplicateItem) ? 0 : -2;
    }
}

static NSMutableDictionary *mcpSecretQuery(const char *account, BOOL deleting) {
    if (!account || migrateCredential("mcp", account, account, deleting) != 0) return nil;
    NSString *name = [NSString stringWithUTF8String:account];
    if (!name) return nil;
    return [@{(__bridge id)kSecClass: (__bridge id)kSecClassGenericPassword,
              (__bridge id)kSecAttrService: @"com.aleph.app.mcp",
              (__bridge id)kSecAttrAccount: name} mutableCopy];
}

int32_t mcpReadSecret(const char *account, void *output, uint32_t capacity) {
    @autoreleasepool {
        NSMutableDictionary *query = mcpSecretQuery(account, NO);
        if (!query || !output) return -2;
        query[(__bridge id)kSecReturnData] = @YES;
        query[(__bridge id)kSecMatchLimit] = (__bridge id)kSecMatchLimitOne;
        CFTypeRef result = NULL;
        OSStatus status = SecItemCopyMatching((__bridge CFDictionaryRef)query, &result);
        if (status == errSecItemNotFound) return -1;
        if (status != errSecSuccess) { if (result) CFRelease(result); return -2; }
        NSData *data = CFBridgingRelease(result);
        if (![data isKindOfClass:[NSData class]] || data.length > capacity) return -2;
        if (data.length > 0) memcpy(output, data.bytes, data.length);
        return (int32_t)data.length;
    }
}

int32_t mcpWriteSecret(const char *account, const void *bytes, uint32_t length) {
    @autoreleasepool {
        NSMutableDictionary *query = mcpSecretQuery(account, NO);
        if (!query || (!bytes && length > 0) || length > 1024 * 1024) return -2;
        NSData *data = [NSData dataWithBytes:bytes length:length];
        NSDictionary *attributes = @{(__bridge id)kSecValueData: data};
        OSStatus status = SecItemUpdate((__bridge CFDictionaryRef)query, (__bridge CFDictionaryRef)attributes);
        if (status == errSecItemNotFound) {
            query[(__bridge id)kSecValueData] = data;
            query[(__bridge id)kSecAttrAccessible] = (__bridge id)kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly;
            status = SecItemAdd((__bridge CFDictionaryRef)query, NULL);
        }
        return status == errSecSuccess ? 0 : -2;
    }
}

int32_t mcpDeleteSecret(const char *account) {
    @autoreleasepool {
        NSMutableDictionary *query = mcpSecretQuery(account, YES);
        if (!query) return -2;
        OSStatus status = SecItemDelete((__bridge CFDictionaryRef)query);
        return status == errSecSuccess || status == errSecItemNotFound ? 0 : -2;
    }
}
