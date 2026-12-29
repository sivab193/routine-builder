# Native app and widgets

The native app uses the same offline workspace and domain rules as web. More contains routines, training plans, meals/pantry, wardrobe, events, finance, travel, circles, review and settings. Native includes field/goal editing and CSV export, recipe plans, meal/wardrobe photos, saved workout prescriptions, RPE/warm-up/superset notes, persistent rest deadlines, module/pair streaks, one-off tasks and unit conversion.

Connected features require the Supabase/Auth configuration in [deployment](deployment.md): account-specific durable private sync, shared grocery add/edit/check/remove with CAS conflicts, circle sharing matrix/invites, comments/reactions/nudges, opt-in challenge progress, check-in recipients and public countdown publishing. Applying migration `202612290009_unpublish_profile.sql` adds complete profile unpublishing, retaining private events.

## Home-screen widgets

More → Home-screen widgets enables a device-only summary. Widgets are disabled initially; routine/event titles require a separate choice. Select one countdown explicitly. Only progress, streak, the next routine label and the selected countdown enter widget storage. No finances, locations, photos, credentials or circle records are copied.

- **Today & streak** opens Today and reflects daily or weekly streak mode.
- **Next moment** opens Events and shows the chosen countdown/count-up.
- Android uses `react-native-android-widget`; iOS uses the SDK-55 version of `expo-widgets` and `@expo/ui`. SDK 55's iOS widget library is alpha; keep it on the matching SDK line.
- Android refreshes on app edits and launcher update callbacks. iOS uses a 24-hour timeline. Data expires rather than showing yesterday's completion as current; open the app after a day away. Hosts control refresh timing, so these are not second-by-second clocks.
- Long-press the home screen, choose Widgets and select Routine Builder. Sizes are small/medium on iOS and resizable on Android. Android widgets opt out of lock-screen hosting. iOS exposes home-screen families only.
- Widget preferences stay on this device and do not sync between accounts/devices. Disable details to replace the OS summary with a neutral prompt. OS redraws may be delayed.
- Expo Go does not contain the widget modules. Runtime guards keep the local app usable; install a native development/release build for actual widgets.

## Verification and builds

```sh
pnpm --filter @routine/mobile exec tsc --noEmit
pnpm --filter @routine/mobile exec expo export --platform android
pnpm --filter @routine/mobile exec expo export --platform ios
pnpm test:native-config
pnpm --filter @routine/mobile exec expo export --platform web --output-dir dist/web
pnpm test:native
```

The browser smoke suite renders the actual native components through React Native Web. It checks tracker history, snapshot-preserving edits, prescriptions/RPE/rest persistence, widget privacy and phone-width navigation. It does not test OS widget hosting, native photo pickers, file share sheets, notification presentation or hosted multi-account flows.

CI generates Android providers and the iOS extension target and inspects permissions/app groups. Separate workflows compile an x86_64 Android debug APK and an unsigned iOS simulator app/extension. The emulator debug APK needs Metro (`pnpm mobile`, then ADB reverse port 8081); it is not a signed production release. Artifact retention is three days. ARM release builds, iOS device signing, App Group provisioning, physical-device permissions and actual widget refresh acceptance remain release checks.

Native Android and unsigned iOS simulator builds passed on GitHub runners. On an isolated Android 15 emulator, the app launched, both widget cards appeared in the picker, and the Today widget rendered its neutral and enabled/redacted states and opened Today on tap. Configuration tests use Metro's actual resolver to check native adapter selection; compiled-APK tests require both `home_screen` and `not_keyguard` flags. A fallback `.ts` file must not shadow platform `.tsx` adapters, and a lock-screen opt-out flag alone does not make a widget eligible for a home-screen picker.

On this Windows workstation, local Android C++ compilation hit Ninja/CMake path-length regeneration failures inside pnpm's dependency layout. JavaScript exports and native configuration checks are separate from this failed APK attempt. Linux CI provides the native build check without changing the user's Windows registry or dependency layout.

Rest timers store an absolute deadline, cancel an old scheduled alert when restarted, and survive process/background interruptions. Alerts require explicit permission and the separate rest-alert toggle, and respect quiet hours. Cancelling or finishing a workout cancels the timer alert. Custom tracker field IDs remain stable on rename; changing the type/unit of an already used field is rejected to preserve history.
