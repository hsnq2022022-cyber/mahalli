# MAHALLI (محلي) - Multi-Business Digital Loyalty Platform

**MAHALLI** (Arabic: محلي, meaning "My Local / Local") is an Android-first, iOS-ready digital loyalty platform crafted specifically for local community merchants and customers. It replaces physical paper punch-cards with an interactive, verified digital stamp and reward experience.

---

## Architecture Overview

MAHALLI adheres strictly to a clean, **Feature-First Architecture** in Flutter:

```
lib/
├── core/
│   ├── constants/             # App-wide constants (Milano demo specs, demo flags)
│   ├── localization/          # Custom JSON-based bilingual localization (EN/AR + RTL)
│   ├── routing/               # Centralized route table & navigation
│   ├── theme/                 # Material 3 theme & color system
│   └── widgets/               # Reusable demo banners and global UI components
├── models/                    # 12 Strongly typed domain models
│   ├── user.dart
│   ├── customer_profile.dart
│   ├── merchant_profile.dart
│   ├── business.dart
│   ├── business_branch.dart
│   ├── loyalty_program.dart
│   ├── loyalty_membership.dart
│   ├── loyalty_card.dart
│   ├── stamp_transaction.dart
│   ├── reward.dart
│   ├── reward_redemption.dart
│   └── activity_entry.dart
├── repositories/              # Repository contracts & separated demo fixtures
│   ├── business_repository.dart
│   ├── loyalty_repository.dart
│   ├── customer_repository.dart
│   └── fixtures/              # Mock fixtures isolated from production interfaces
├── features/
│   ├── onboarding/            # Role selection (Customer vs Merchant Shell) & language toggle
│   ├── customer/              # Customer-facing loyalty features
│   │   ├── home/              # Hero card, stats, featured spots, recent activity
│   │   ├── discover/          # Search and category-filtered local businesses
│   │   ├── business_details/  # Branch info, about section, program details, membership
│   │   ├── loyalty/           # Interactive stamp cards & stamp transaction details
│   │   ├── rewards/           # Reward catalog, eligibility calculation & demo claim
│   │   ├── activity/          # Activity history timeline
│   │   └── profile/           # User tier, language switcher, privacy notice
│   ├── merchant/              # Stage 2 Merchant Console placeholder shell
│   └── wallet/                # Abstract interfaces for Apple & Google Wallet passes
```

---

## Milano Coffee Demo Card (Core Requirement)

The app features the reference demo loyalty card:
- **Business**: Milano Coffee / ميلانو كوفي
- **Program**: "1 Stamp per Qualifying Visit" / "ختم لكل زيارة مؤهلة"
- **Required Stamps**: 8
- **Earned Stamps**: 6
- **Remaining Stamps**: 2
- **Widget Representation**: Real Flutter widgets showing **exactly 6 filled slots** (gold badges with coffee icons and index numbers) and **2 empty slots** (dashed outline, ready for future visits).
- **Dynamic Calculation**: Stamp counts and thresholds are dynamic per program (`LoyaltyProgram.requiredStamps`), never hardcoded globally.

---

## Bilingual & RTL/LTR Support

- **English default** (`assets/translations/en.json`)
- **Full Arabic support** (`assets/translations/ar.json`)
- Dynamic text replacement with arguments (`{earned}`, `{required}`, `{count}`, `{days}`)
- Runtime language toggle with instant `Directionality` update (`isRtl` for Arabic, LTR for English)
- **Zero hardcoded UI strings**.

---

## Demo Mode Disclaimers

MAHALLI operates in strict **Demo Mode**:
1. All data is served from local in-memory fixtures.
2. Apple Wallet (.pkpass) and Google Wallet integration interfaces are defined in `lib/features/wallet/interfaces/wallet_pass_service.dart`. In demo mode, passes are simulated and safe disclaimers are presented.
3. No live backend authentication, payment processing, or camera QR validation is claimed or executed.

---

## Verification & Testing

### Test Suite Structure
- `test/unit/progress_calculation_test.dart`: Validates progress ratios and thresholds:
  - 6/8 (Milano Coffee: 2 remaining, progress 0.75, not eligible)
  - 0/5 (Fresh card: 5 remaining, progress 0.0, not eligible)
  - 5/5 (Threshold met: 0 remaining, progress 1.0, eligible)
  - Above threshold (9/8: clamped progress, eligible)
  - Dynamic stamp counts (10, 12 stamps)
- `test/unit/models_test.dart`: Validates domain models, bilingual getters, and role checks.
- `test/unit/repositories_test.dart`: Validates repository query filters, categories, and card retrieval.
- `test/localization/localization_test.dart`: Validates EN default, Arabic switch, and RTL logic.
- `test/widget/milano_card_test.dart`: Verifies the interactive Milano card renders 8 total slots (6 filled, 2 empty), handles slot taps, and toggles QR view.
- `test/widget/home_screen_test.dart`: Tests home screen rendering with quick stats and hero card.
- `test/widget/discover_screen_test.dart`: Tests search bar, category chips, and business cards.
- `test/widget/business_details_screen_test.dart`: Tests business info, branches, and program view.
- `test/widget/my_cards_screen_test.dart`: Tests active loyalty cards list.

### Running Verification (When Flutter SDK is installed)
```bash
flutter --version
dart --version
flutter pub get
flutter analyze
flutter test
flutter build apk --debug
```
