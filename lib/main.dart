import 'dart:async';
import 'dart:math' as math;
import 'dart:ui' show PlatformDispatcher;

import 'package:flutter/foundation.dart'
    show TargetPlatform, defaultTargetPlatform, kDebugMode, kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_localizations/flutter_localizations.dart';

import 'javascript_habitat_scene.dart';
import 'nostr/nostr_activity.dart';
import 'nostr/nostr_service.dart';
import 'pixel_habitat_scene.dart';
import 'scene_controller.dart';
import 'scene_model.dart';

bool get _debugUnlocks =>
    kDebugMode &&
    !kIsWeb &&
    const bool.fromEnvironment('ZAPAGOTCHI_DEBUG_UNLOCKS') &&
    defaultTargetPlatform == TargetPlatform.android;

void main() => runApp(const ZapagotchiApp());

class ZapagotchiApp extends StatefulWidget {
  const ZapagotchiApp({super.key});

  @override
  State<ZapagotchiApp> createState() => _ZapagotchiAppState();
}

class _ZapagotchiAppState extends State<ZapagotchiApp> {
  late AppLanguage _language;

  @override
  void initState() {
    super.initState();
    // The operating-system locale/region is available before onboarding and
    // does not require a privacy-invasive geographic location permission.
    _language = AppLanguage.fromLocale(PlatformDispatcher.instance.locale);
  }

  @override
  Widget build(BuildContext context) => MaterialApp(
        debugShowCheckedModeBanner: false,
        title: 'Zapagotchi',
        locale: _language.locale,
        supportedLocales: AppLanguage.values.map((language) => language.locale),
        localizationsDelegates: GlobalMaterialLocalizations.delegates,
        theme: ThemeData(
          useMaterial3: true,
          colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF7852C7)),
          scaffoldBackgroundColor: const Color(0xFFF8F3EE),
          textTheme: const TextTheme(
            headlineMedium: TextStyle(
                color: Color(0xFF28213F),
                fontSize: 28,
                fontWeight: FontWeight.w800,
                letterSpacing: -.8),
            titleLarge: TextStyle(
                color: Color(0xFF28213F),
                fontSize: 19,
                fontWeight: FontWeight.w800),
            bodyMedium:
                TextStyle(color: Color(0xFF625970), fontSize: 14, height: 1.4),
          ),
        ),
        home: HabitatScreen(
            language: _language,
            onLanguageChanged: (language) =>
                setState(() => _language = language)),
      );
}

class HabitatScreen extends StatefulWidget {
  const HabitatScreen(
      {super.key, required this.language, required this.onLanguageChanged});
  final AppLanguage language;
  final ValueChanged<AppLanguage> onLanguageChanged;
  @override
  State<HabitatScreen> createState() => _HabitatScreenState();
}

class _HabitatScreenState extends State<HabitatScreen>
    with SingleTickerProviderStateMixin {
  static const _profileRefreshInterval = Duration(minutes: 5);

  SceneController? _legacyScene;
  SceneController get _scene => _legacyScene ??= SceneController(
      vsync: this, canWander: () => !_showWelcome && !_overlayOpen);
  late final AppLifecycleListener _lifecycle;
  final NostrService _nostrService = NostrService();
  Timer? _profileRefreshTimer;
  Timer? _toastTimer;
  HabitatTab _tab = HabitatTab.habitat;
  int _taps = 0;
  bool _showWelcome = true;
  bool _showNpubSheet = false;
  bool _showSettings = false;
  String _petName = 'Ziggy';
  String _npub = '';
  HabitatKind _habitat = HabitatKind.forest;
  String _personality = 'Curioso';
  String _selectedDecoration = 'Fiori di campo';
  bool _notificationsEnabled = false;
  DayPhase _dayPhase = DayPhase.noon;
  WeatherKind _weather = WeatherKind.clear;
  String _toast = '';
  NostrActivity _nostrActivity = NostrActivity.empty;
  bool _syncing = false;
  int _syncGeneration = 0;
  int _interactionXp = 0;
  EvolutionStage? _previewStage;

  EvolutionProgress get _progress =>
      EvolutionProgress(_nostrActivity.experience + _interactionXp);

  bool get _overlayOpen =>
      _showNpubSheet || _showSettings || _tab != HabitatTab.habitat;

  @override
  void initState() {
    super.initState();
    // Timers and the scene ticker only run while the app is on screen:
    // no background wake-ups, no relay traffic nobody is looking at.
    _lifecycle = AppLifecycleListener(onStateChange: (state) {
      final visible = state == AppLifecycleState.resumed ||
          state == AppLifecycleState.inactive;
      visible ? _resume() : _pause();
    });
    _startProfileRefresh();
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    _legacyScene?.dispose();
    _profileRefreshTimer?.cancel();
    _toastTimer?.cancel();
    super.dispose();
  }

  void _pause() {
    _legacyScene?.pause();
    _profileRefreshTimer?.cancel();
    _profileRefreshTimer = null;
  }

  void _resume() {
    _legacyScene?.resume();
    _startProfileRefresh();
  }

  void _startProfileRefresh() {
    _profileRefreshTimer ??= Timer.periodic(_profileRefreshInterval, (_) {
      if (_npub.isNotEmpty && !_syncing) unawaited(_refreshProfileActivity());
    });
  }

  void _showToast(String text,
      {Duration duration = const Duration(milliseconds: 4600)}) {
    _toastTimer?.cancel();
    setState(() => _toast = text);
    _toastTimer = Timer(duration, () {
      if (mounted) setState(() => _toast = '');
    });
  }

  void _recordPetTap(PetMove move) {
    _taps++;
    _interactionXp += 2;
    _showToast(switch (move) {
      PetMove.cheer => 'Sta saltellando felice davanti a te.',
      PetMove.jump => 'Un salto e ricade sul sentiero.',
      PetMove.somersault => 'Si raccoglie e fa una capriola.',
      PetMove.teleport => 'Scompare in un lampo e ricompare lì vicino.',
      PetMove.ninja => 'Si acquatta in una nuvola di polvere.',
      _ => 'Ti ha visto: ora si gira e ti studia.',
    });
  }

  void _recordRetreat() =>
      _showToast('Troppo a lungo! $_petName si innervosisce e si allontana.');

  void _tapEmpty() =>
      _showToast('Il vento muove il piccolo mondo di $_petName.');

  void _recordObjectTap(HabitatObjectDefinition object) {
    _interactionXp += 1;
    _showToast('${object.icon} ${object.feedbackFor(_petName)}');
  }

  void _recordDepth(int depth) {
    _showToast('$_petName si sposta sul livello ${depth + 1} del sentiero.',
        duration: const Duration(seconds: 2));
  }

  Widget _buildHabitat(EvolutionStage stage) {
    if (JavaScriptHabitatScene.isSupported) {
      return JavaScriptHabitatScene(
        habitat: _habitat,
        dayPhase: _dayPhase,
        weather: _weather,
        stage: stage,
        wander: !_showWelcome && !_overlayOpen,
        onPet: _recordPetTap,
        onRetreat: _recordRetreat,
        onObject: _recordObjectTap,
        onDepth: _recordDepth,
        onEmpty: _tapEmpty,
      );
    }
    return PixelHabitatScene(
      controller: _scene,
      habitat: _habitat,
      dayPhase: _dayPhase,
      weather: _weather,
      stage: stage,
      onPetTap: () => _recordPetTap(_scene.tickle()),
      onPetLongPress: () {
        _scene.retreat();
        _recordRetreat();
      },
      onObjectTap: (object) {
        _scene.visit(object);
        _recordObjectTap(object);
      },
      onDepthChange: (depth) {
        _scene.moveToLane(depth);
        _recordDepth(depth);
      },
      onEmptyTap: _tapEmpty,
    );
  }

  /// Back closes the topmost sheet before it may leave the app.
  void _closeTopOverlay() => setState(() {
        if (_showNpubSheet) {
          _showNpubSheet = false;
        } else if (_showSettings) {
          _showSettings = false;
        } else {
          _tab = HabitatTab.habitat;
        }
      });

  void _showPersonalityPicker() {
    const personalities = [
      'Curioso',
      'Timido',
      'Esploratore',
      'Sonnacchioso',
      'Drammatico',
      'Socievole',
    ];
    showModalBottomSheet<void>(
        context: context,
        backgroundColor: Colors.transparent,
        builder: (context) => _ChoiceSheet<String>(
              title: 'Scegli la personalità',
              values: personalities,
              selected: _personality,
              label: (value) => value,
              onSelected: (value) {
                setState(() => _personality = value);
                Navigator.pop(context);
              },
            ));
  }

  void _showEvolutionPreview() => showModalBottomSheet<void>(
        context: context,
        backgroundColor: Colors.transparent,
        builder: (context) => _ChoiceSheet<EvolutionStage?>(
          title: 'Anteprima evoluzione',
          values: const [null, ...EvolutionStage.values],
          selected: _previewStage,
          label: (stage) => stage?.title ?? 'Progressione normale',
          onSelected: (stage) {
            setState(() => _previewStage = stage);
            Navigator.pop(context);
          },
        ),
      );

  void _showHabitatPicker() {
    showModalBottomSheet<void>(
        context: context,
        backgroundColor: Colors.transparent,
        builder: (context) => _ChoiceSheet<HabitatKind>(
              title: 'Scegli l’ambientazione',
              values: HabitatKind.values,
              selected: _habitat,
              label: (value) => '${value.icon}  ${value.title}',
              onSelected: (value) {
                setState(() => _habitat = value);
                Navigator.pop(context);
              },
            ));
  }

  void _showDayPhasePicker() {
    showModalBottomSheet<void>(
        context: context,
        backgroundColor: Colors.transparent,
        builder: (context) => _ChoiceSheet<DayPhase>(
              title: 'Momento della giornata',
              values: DayPhase.values,
              selected: _dayPhase,
              label: (value) => '${value.icon}  ${value.label}',
              onSelected: (value) {
                setState(() => _dayPhase = value);
                Navigator.pop(context);
              },
            ));
  }

  void _showWeatherPicker() {
    showModalBottomSheet<void>(
        context: context,
        backgroundColor: Colors.transparent,
        builder: (context) => _ChoiceSheet<WeatherKind>(
              title: 'Condizioni meteo',
              values: WeatherKind.values,
              selected: _weather,
              label: (value) => '${value.icon}  ${value.label}',
              onSelected: (value) {
                setState(() => _weather = value);
                Navigator.pop(context);
              },
            ));
  }

  void _showLanguagePicker() => showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.transparent,
      builder: (context) => _ChoiceSheet<AppLanguage>(
          title: 'Lingua dell’app',
          values: AppLanguage.values,
          selected: widget.language,
          label: (value) => value.nativeName,
          onSelected: (value) {
            widget.onLanguageChanged(value);
            Navigator.pop(context);
          }));

  void _toggleNotifications() => setState(() {
        _notificationsEnabled = !_notificationsEnabled;
      });

  void _selectDecoration(String title, bool unlocked) {
    if (!unlocked) {
      _showToast('Questa decorazione si sblocca esplorando.');
      return;
    }
    setState(() => _selectedDecoration = title);
    _showToast('$title applicata al tuo habitat.');
  }

  void _showRename() => showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (context) => _RenameSheet(
          initialName: _petName,
          onSave: (name) => setState(() => _petName = name)));

  Future<void> _connectNpub(String value) async {
    setState(() {
      _showNpubSheet = false;
      // Another identity's diary must never feed this one.
      if (value != _npub) _nostrActivity = NostrActivity.empty;
      _npub = value;
    });
    if (value.isEmpty) {
      _syncGeneration++;
      setState(() => _syncing = false);
      _showToast('Resterai in modalità esploratore.');
      return;
    }
    _showToast('Sto ascoltando il tuo mondo…');
    await _refreshProfileActivity(announce: true);
  }

  Future<void> _refreshProfileActivity({bool announce = false}) async {
    final identity = _npub;
    if (identity.isEmpty || (_syncing && !announce)) return;
    // A newer request (or a new identity) supersedes this one.
    final generation = ++_syncGeneration;
    final previousExperience = _nostrActivity.experience;
    setState(() => _syncing = true);
    final lookup = await _nostrService.readPublicActivity(identity);
    if (!mounted || generation != _syncGeneration) return;
    final activity = lookup.activity;
    setState(() {
      _syncing = false;
      // Nostr events are immutable: when a relay is temporarily silent, the
      // last successful diary is safer than an empty one.
      if (activity.hasActivity || !_nostrActivity.hasActivity) {
        _nostrActivity = activity;
      }
    });
    final message = switch (lookup.status) {
      NostrLookupStatus.invalidIdentity =>
        'Non riconosco questa identità: usa un npub o un nome@dominio.',
      NostrLookupStatus.unreachable when announce =>
        'Non riesco a raggiungere i relay. Riproverò più tardi.',
      NostrLookupStatus.unreachable => null,
      NostrLookupStatus.ok when announce => activity.hasActivity
          ? 'Il tuo mondo si sta svegliando.'
          : 'Il nido è quieto. Torna presto a trovarlo.',
      NostrLookupStatus.ok => _nostrActivity.experience > previousExperience
          ? 'Diario aggiornato: nuove attività trovate.'
          : null,
    };
    if (message != null) {
      _showToast(message, duration: const Duration(seconds: 3));
    }
  }

  @override
  Widget build(BuildContext context) {
    final progress = _progress;
    final evolution =
        _debugUnlocks ? _previewStage ?? progress.stage : progress.stage;
    return PopScope(
      canPop: !_overlayOpen,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _closeTopOverlay();
      },
      child: Scaffold(
        body: SafeArea(
          bottom: false,
          child: Stack(children: [
            Positioned.fill(child: _buildHabitat(evolution)),
            _TopMood(
                status: _syncing
                    ? 'Sto ascoltando…'
                    : '${_weather.icon} ${_weather.label}',
                stage: '${evolution.shortTitle} · ${evolution.title}',
                onSettings: () => setState(() => _showSettings = true)),
            if (_toast.isNotEmpty) _Toast(text: _toast),
            if (_tab != HabitatTab.habitat)
              _ContextPanel(
                  tab: _tab,
                  petName: _petName,
                  taps: _taps,
                  progress: progress,
                  activity: _nostrActivity,
                  personality: _personality,
                  selectedDecoration: _selectedDecoration,
                  onClose: () => setState(() => _tab = HabitatTab.habitat),
                  onRename: _showRename,
                  onPersonality: _showPersonalityPicker,
                  previewStage: _previewStage,
                  onEvolutionPreview:
                      _debugUnlocks ? _showEvolutionPreview : null,
                  onDecoration: _selectDecoration),
            if (_showWelcome)
              _OnboardingOverlay(
                  initialName: _petName,
                  onFinish: (identity, name) {
                    setState(() {
                      _petName = name.isEmpty ? _petName : name;
                      _showWelcome = false;
                    });
                    if (identity.isNotEmpty) _connectNpub(identity);
                  }),
            if (_showNpubSheet)
              _NpubOverlay(
                  current: _npub,
                  onClose: () => setState(() => _showNpubSheet = false),
                  onSave: _connectNpub),
            if (_showSettings)
              _SettingsOverlay(
                  onClose: () => setState(() => _showSettings = false),
                  habitat: _habitat,
                  onHabitat: _showHabitatPicker,
                  dayPhase: _dayPhase,
                  onDayPhase: _showDayPhasePicker,
                  weather: _weather,
                  onWeather: _showWeatherPicker,
                  identityConnected: _npub.isNotEmpty,
                  onIdentity: () => setState(() {
                        _showSettings = false;
                        _showNpubSheet = true;
                      }),
                  language: widget.language.nativeName,
                  onLanguage: _showLanguagePicker,
                  notificationsEnabled: _notificationsEnabled,
                  onNotifications: _toggleNotifications),
            if (!_showWelcome && !_overlayOpen)
              Positioned(
                  left: 12,
                  right: 12,
                  // Clear of the gesture bar on edge-to-edge Android.
                  bottom: 14 + MediaQuery.paddingOf(context).bottom,
                  child: _BottomNav(
                      selected: _tab,
                      onSelected: (tab) {
                        setState(() => _tab = tab);
                        if (tab == HabitatTab.diary) {
                          unawaited(_refreshProfileActivity());
                        }
                      })),
          ]),
        ),
      ),
    );
  }
}

class _TopMood extends StatelessWidget {
  const _TopMood(
      {required this.status, required this.stage, required this.onSettings});
  final String status;
  final String stage;
  final VoidCallback onSettings;
  // A row instead of fixed offsets: a long weather label can no longer slide
  // under the evolution title.
  @override
  Widget build(BuildContext context) => Positioned(
      left: 18,
      right: 8,
      top: 8,
      child: Row(children: [
        ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 170),
            child: DecoratedBox(
                decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: .78),
                    borderRadius: BorderRadius.circular(18)),
                child: Padding(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 13, vertical: 9),
                    child: Row(mainAxisSize: MainAxisSize.min, children: [
                      const Icon(Icons.wb_sunny_rounded,
                          size: 17, color: Color(0xFFD9894A)),
                      const SizedBox(width: 7),
                      Flexible(
                          child: Text(status,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                  fontSize: 12,
                                  color: Color(0xFF544969),
                                  fontWeight: FontWeight.w700)))
                    ])))),
        const SizedBox(width: 12),
        Expanded(
            child: Text(stage,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                textAlign: TextAlign.end,
                style: const TextStyle(
                    color: Color(0xFF665979),
                    fontSize: 12,
                    fontWeight: FontWeight.w700))),
        const SizedBox(width: 6),
        IconButton(
            onPressed: onSettings,
            tooltip: 'Impostazioni',
            icon: const Icon(Icons.more_horiz_rounded),
            color: const Color(0xFF4E3E65),
            style: IconButton.styleFrom(
                backgroundColor: Colors.white.withValues(alpha: .7))),
      ]));
}

class _BottomNav extends StatelessWidget {
  const _BottomNav({required this.selected, required this.onSelected});
  final HabitatTab selected;
  final ValueChanged<HabitatTab> onSelected;
  @override
  Widget build(BuildContext context) => Material(
      elevation: 8,
      shadowColor: const Color(0x4428213F),
      color: const Color(0xFFFDFBFA).withValues(alpha: .94),
      borderRadius: BorderRadius.circular(25),
      child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 7),
          child:
              Row(mainAxisAlignment: MainAxisAlignment.spaceAround, children: [
            _NavItem(
                icon: Icons.park_rounded,
                label: 'Habitat',
                tab: HabitatTab.habitat,
                selected: selected,
                onSelected: onSelected),
            _NavItem(
                icon: Icons.pets_rounded,
                label: 'Pet',
                tab: HabitatTab.pet,
                selected: selected,
                onSelected: onSelected),
            _NavItem(
                icon: Icons.menu_book_rounded,
                label: 'Diario',
                tab: HabitatTab.diary,
                selected: selected,
                onSelected: onSelected),
            _NavItem(
                icon: Icons.local_florist_rounded,
                label: 'Decora',
                tab: HabitatTab.decorations,
                selected: selected,
                onSelected: onSelected),
          ])));
}

class _NavItem extends StatelessWidget {
  const _NavItem(
      {required this.icon,
      required this.label,
      required this.tab,
      required this.selected,
      required this.onSelected});
  final IconData icon;
  final String label;
  final HabitatTab tab;
  final HabitatTab selected;
  final ValueChanged<HabitatTab> onSelected;
  @override
  Widget build(BuildContext context) {
    final active = selected == tab;
    return Expanded(
        child: InkWell(
            borderRadius: BorderRadius.circular(18),
            onTap: () => onSelected(tab),
            child: AnimatedContainer(
                duration: const Duration(milliseconds: 250),
                padding: const EdgeInsets.symmetric(vertical: 8),
                decoration: BoxDecoration(
                    color:
                        active ? const Color(0xFFEDE3F8) : Colors.transparent,
                    borderRadius: BorderRadius.circular(18)),
                child: Column(mainAxisSize: MainAxisSize.min, children: [
                  Icon(icon,
                      size: 21,
                      color: active
                          ? const Color(0xFF6945AB)
                          : const Color(0xFF9D93A8)),
                  const SizedBox(height: 3),
                  Text(label,
                      style: TextStyle(
                          fontSize: 10,
                          fontWeight:
                              active ? FontWeight.w800 : FontWeight.w600,
                          color: active
                              ? const Color(0xFF6945AB)
                              : const Color(0xFF827889)))
                ]))));
  }
}

class _OnboardingOverlay extends StatefulWidget {
  const _OnboardingOverlay({required this.initialName, required this.onFinish});
  final String initialName;
  final void Function(String identity, String name) onFinish;
  @override
  State<_OnboardingOverlay> createState() => _OnboardingOverlayState();
}

class _OnboardingOverlayState extends State<_OnboardingOverlay> {
  final _page = PageController();
  late final _identity = TextEditingController();
  late final _name = TextEditingController(text: widget.initialName);
  int _index = 0;
  @override
  void dispose() {
    _page.dispose();
    _identity.dispose();
    _name.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Positioned.fill(
      child: ColoredBox(
        color: const Color(0xAA2B2045),
        child: LayoutBuilder(
          builder: (context, constraints) => Align(
            alignment: Alignment.bottomCenter,
            child: _Sheet(
              scrollable: false,
              child: SizedBox(
                // Shrinks with the keyboard, small screens and large fonts;
                // the pages scroll instead of overflowing.
                height: math.max(0, math.min(410, constraints.maxHeight - 72)),
                child: Column(
                  children: [
                    const _SheetHandle(),
                    Expanded(
                      child: PageView(
                        controller: _page,
                        onPageChanged: (value) =>
                            setState(() => _index = value),
                        children: [_introPage(), _identityPage()],
                      ),
                    ),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: List.generate(2, _pageDot),
                    ),
                    const SizedBox(height: 9),
                    SizedBox(
                      width: double.infinity,
                      child: FilledButton(
                        onPressed: _continue,
                        child: Text(
                            _index == 0 ? 'Continua' : 'Entra nel tuo habitat'),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _introPage() => LayoutBuilder(
      builder: (context, constraints) => SingleChildScrollView(
          child: ConstrainedBox(
              constraints: BoxConstraints(minHeight: constraints.maxHeight),
              child: const Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Text('C’è qualcuno nel nido.',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                          fontSize: 27,
                          fontWeight: FontWeight.w900,
                          color: Color(0xFF28213F),
                          letterSpacing: -.7)),
                  SizedBox(height: 10),
                  Text(
                      'Zapagotchi è un compagno vivo nel suo habitat. Toccalo per richiamare la sua attenzione e tocca fiori, acqua, insetti, ulivi e lanterne: si avvicina davvero, cambia attività e ogni scoperta gli dà esperienza. La tua attività Nostr pubblica può farlo crescere ancora; momento della giornata e meteo li scegli tu.',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                          color: Color(0xFF756A81), fontSize: 15, height: 1.4)),
                  SizedBox(height: 22),
                  _PetBadge(),
                ],
              ))));

  Widget _identityPage() => SingleChildScrollView(
          child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('Dagli un mondo e un nome.',
              style: TextStyle(
                  fontSize: 25,
                  fontWeight: FontWeight.w900,
                  color: Color(0xFF28213F))),
          const SizedBox(height: 8),
          const Text(
              'Puoi incollare un npub oppure un indirizzo NIP-05 (nome@dominio). La lettura è pubblica e in sola lettura.',
              style: TextStyle(color: Color(0xFF756A81), height: 1.35)),
          const SizedBox(height: 15),
          _IdentityField(
              controller: _identity,
              decoration: _onboardingInput(
                  'npub1… oppure nome@dominio', Icons.key_rounded)),
          const SizedBox(height: 12),
          TextField(
              controller: _name,
              maxLength: 16,
              decoration: _onboardingInput(
                  'Nome dello Zapagotchi', Icons.pets_rounded)),
        ],
      ));

  Widget _pageDot(int index) => AnimatedContainer(
      duration: const Duration(milliseconds: 180),
      width: index == _index ? 20 : 7,
      height: 7,
      margin: const EdgeInsets.all(4),
      decoration: BoxDecoration(
          color: index == _index
              ? const Color(0xFF7852C7)
              : const Color(0xFFE2D8E8),
          borderRadius: BorderRadius.circular(8)));

  void _continue() {
    if (_index == 0) {
      setState(() => _index = 1);
      _page.nextPage(
          duration: const Duration(milliseconds: 260), curve: Curves.easeOut);
    } else {
      widget.onFinish(_identity.text.trim(), _name.text.trim());
    }
  }

  InputDecoration _onboardingInput(String hint, IconData icon) =>
      InputDecoration(
          prefixIcon: Icon(icon),
          hintText: hint,
          filled: true,
          fillColor: const Color(0xFFF3EEF9),
          border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(17),
              borderSide: BorderSide.none));
}

/// Identity input: never autocorrected, suggested or learned by the keyboard,
/// and bounded so a runaway paste cannot reach the parser.
class _IdentityField extends StatelessWidget {
  const _IdentityField({required this.controller, required this.decoration});
  final TextEditingController controller;
  final InputDecoration decoration;
  @override
  Widget build(BuildContext context) => TextField(
      controller: controller,
      autocorrect: false,
      enableSuggestions: false,
      enableIMEPersonalizedLearning: false,
      inputFormatters: [LengthLimitingTextInputFormatter(320)],
      decoration: decoration);
}

class _PetBadge extends StatelessWidget {
  const _PetBadge();
  @override
  Widget build(BuildContext context) =>
      Row(mainAxisAlignment: MainAxisAlignment.center, children: [
        Container(
            width: 48,
            height: 48,
            decoration: BoxDecoration(
                color: const Color(0xFFE6D8F3),
                borderRadius: BorderRadius.circular(17)),
            child: const Icon(Icons.pets_rounded,
                color: Color(0xFF704AAE), size: 28)),
        const SizedBox(width: 12),
        const Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('il tuo compagno',
              style: TextStyle(
                  color: Color(0xFF93869C),
                  fontSize: 11,
                  fontWeight: FontWeight.w700)),
          Text('Zapagotchi',
              style: TextStyle(
                  color: Color(0xFF3D3155),
                  fontWeight: FontWeight.w900,
                  fontSize: 18))
        ])
      ]);
}

class _ContextPanel extends StatelessWidget {
  const _ContextPanel(
      {required this.tab,
      required this.petName,
      required this.taps,
      required this.progress,
      required this.activity,
      required this.personality,
      required this.selectedDecoration,
      required this.onClose,
      required this.onRename,
      required this.onPersonality,
      required this.previewStage,
      required this.onEvolutionPreview,
      required this.onDecoration});
  final HabitatTab tab;
  final String petName;
  final int taps;
  final EvolutionProgress progress;
  final NostrActivity activity;
  final String personality;
  final String selectedDecoration;
  final VoidCallback onClose;
  final VoidCallback onRename;
  final VoidCallback onPersonality;
  final EvolutionStage? previewStage;
  final VoidCallback? onEvolutionPreview;
  final void Function(String title, bool unlocked) onDecoration;
  @override
  Widget build(BuildContext context) {
    final title = switch (tab) {
      HabitatTab.pet => petName,
      HabitatTab.diary => 'Il diario',
      HabitatTab.decorations => 'Piccole cose',
      _ => 'Habitat'
    };
    final wreathUnlocked = _debugUnlocks || taps > 2;
    final pondUnlocked = _debugUnlocks || taps > 5;
    return Positioned.fill(
        child: ColoredBox(
            color: const Color(0x55332A4C),
            child: Align(
                alignment: Alignment.bottomCenter,
                child: _Sheet(
                    child: Column(
                        mainAxisSize: MainAxisSize.min,
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                      _SheetTitle(title: title, fontSize: 25, onClose: onClose),
                      const SizedBox(height: 4),
                      if (tab == HabitatTab.pet) ...[
                        const Text(
                            'Curioso, drammatico e sempre un po’ spettinato.',
                            style: TextStyle(color: Color(0xFF756A81))),
                        const SizedBox(height: 18),
                        _EvolutionProgress(progress: progress),
                        if (onEvolutionPreview != null)
                          _SettingRow(
                              icon: Icons.science_outlined,
                              label: 'Anteprima evoluzione',
                              detail: previewStage?.shortTitle ??
                                  'Progressione normale',
                              onTap: onEvolutionPreview),
                        const SizedBox(height: 8),
                        _DiaryLine(
                            icon: Icons.favorite_rounded,
                            title: 'Gli piace quando lo guardi',
                            body: taps == 0
                                ? 'Prova a toccarlo nel prato.'
                                : 'Oggi gli hai regalato un sorriso.'),
                        _DiaryLine(
                            icon: Icons.auto_awesome_rounded,
                            title: 'Personalità',
                            body: '$personality · tocca per modificare',
                            onTap: onPersonality),
                        TextButton.icon(
                            onPressed: onRename,
                            icon: const Icon(Icons.edit_rounded, size: 17),
                            label: const Text('Cambia nome')),
                      ] else if (tab == HabitatTab.diary) ...[
                        _DiaryCard(
                            icon: Icons.auto_awesome_rounded,
                            title: '${progress.totalXp} XP raccolti',
                            text:
                                'Post, commenti, share e zap nutrono la crescita. Le esplorazioni nel mondo valgono +1 XP.'),
                        _DiaryCard(
                            icon: Icons.bolt_rounded,
                            title: 'Attività Nostr',
                            text:
                                '${activity.posts} post · ${activity.photoPosts} foto · ${activity.videoPosts} video · ${activity.comments} commenti · ${activity.shares} share'),
                        _DiaryCard(
                            icon: Icons.currency_bitcoin_rounded,
                            title: 'Zap',
                            text:
                                '${activity.zapsSent} inviati · ${activity.zapsReceived} ricevuti'),
                      ] else if (tab == HabitatTab.decorations) ...[
                        const Text('Il tuo habitat conserva ogni ricordo.',
                            style: TextStyle(color: Color(0xFF756A81))),
                        const SizedBox(height: 16),
                        _DecorationTile(
                            icon: Icons.local_florist_rounded,
                            title: 'Fiori di campo',
                            detail: 'Soffici e profumati',
                            unlocked: true,
                            selected: selectedDecoration == 'Fiori di campo',
                            onTap: () => onDecoration('Fiori di campo', true)),
                        _DecorationTile(
                            icon: Icons.wb_sunny_rounded,
                            title: 'Ghirlanda solare',
                            detail: 'Si illumina al tramonto',
                            unlocked: wreathUnlocked,
                            selected: selectedDecoration == 'Ghirlanda solare',
                            onTap: () => onDecoration(
                                'Ghirlanda solare', wreathUnlocked)),
                        _DecorationTile(
                            icon: Icons.water_rounded,
                            title: 'Piccolo stagno',
                            detail: 'Si sblocca esplorando',
                            unlocked: pondUnlocked,
                            selected: selectedDecoration == 'Piccolo stagno',
                            onTap: () =>
                                onDecoration('Piccolo stagno', pondUnlocked)),
                      ] else
                        const Text('Qui il mondo cresce con te.',
                            style: TextStyle(color: Color(0xFF756A81))),
                      const SizedBox(height: 8),
                    ])))));
  }
}

class _DiaryLine extends StatelessWidget {
  const _DiaryLine(
      {required this.icon,
      required this.title,
      required this.body,
      this.onTap});
  final IconData icon;
  final String title;
  final String body;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 8),
          child: Row(children: [
            Container(
                width: 38,
                height: 38,
                decoration: BoxDecoration(
                    color: const Color(0xFFF1E8F9),
                    borderRadius: BorderRadius.circular(13)),
                child: Icon(icon, color: const Color(0xFF7852C7), size: 19)),
            const SizedBox(width: 11),
            Expanded(
                child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                  Text(title,
                      style: const TextStyle(
                          fontWeight: FontWeight.w800,
                          color: Color(0xFF3E3154))),
                  Text(body,
                      style: const TextStyle(
                          fontSize: 12, color: Color(0xFF81758A)))
                ]))
          ])));
}

class _EvolutionProgress extends StatelessWidget {
  const _EvolutionProgress({required this.progress});
  final EvolutionProgress progress;

  @override
  Widget build(BuildContext context) {
    final stage = progress.stage;
    return Container(
        padding: const EdgeInsets.all(13),
        decoration: BoxDecoration(
            color: const Color(0xFFF4EAF6),
            borderRadius: BorderRadius.circular(17)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            const Icon(Icons.auto_awesome_rounded,
                size: 17, color: Color(0xFF8E62BC)),
            const SizedBox(width: 7),
            Expanded(
                child: Text(stage.title,
                    style: const TextStyle(
                        color: Color(0xFF493362),
                        fontWeight: FontWeight.w900))),
            Text('${stage.index + 1}/${EvolutionStage.values.length}',
                style: const TextStyle(
                    color: Color(0xFF8E7A98),
                    fontSize: 11,
                    fontWeight: FontWeight.w700))
          ]),
          const SizedBox(height: 9),
          ClipRRect(
              borderRadius: BorderRadius.circular(8),
              child: LinearProgressIndicator(
                  minHeight: 7,
                  value: progress.value,
                  backgroundColor: const Color(0xFFE1D2E8),
                  valueColor: const AlwaysStoppedAnimation(Color(0xFF9A70C4)))),
          const SizedBox(height: 7),
          Row(children: [
            Text(progress.progressText,
                style: const TextStyle(
                    color: Color(0xFF8E62BC),
                    fontSize: 12,
                    fontWeight: FontWeight.w800)),
            const Spacer(),
            Text('${progress.totalXp} XP totali',
                style: const TextStyle(color: Color(0xFF8E7A98), fontSize: 11)),
          ]),
          const SizedBox(height: 5),
          Text(stage.hint,
              style: const TextStyle(
                  color: Color(0xFF796982), fontSize: 12, height: 1.25))
        ]));
  }
}

class _DiaryCard extends StatelessWidget {
  const _DiaryCard(
      {required this.icon, required this.title, required this.text});
  final IconData icon;
  final String title;
  final String text;
  @override
  Widget build(BuildContext context) => Container(
      margin: const EdgeInsets.only(bottom: 11),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
          color: const Color(0xFFF7F2F9),
          borderRadius: BorderRadius.circular(18)),
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Icon(icon, size: 19, color: const Color(0xFFD08B59)),
        const SizedBox(width: 11),
        Expanded(
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(title,
              style: const TextStyle(
                  fontWeight: FontWeight.w800,
                  color: Color(0xFF51415D),
                  fontSize: 12)),
          const SizedBox(height: 4),
          Text(text,
              style: const TextStyle(color: Color(0xFF655A70), height: 1.35))
        ]))
      ]));
}

class _DecorationTile extends StatelessWidget {
  const _DecorationTile(
      {required this.icon,
      required this.title,
      required this.detail,
      required this.unlocked,
      required this.selected,
      required this.onTap});
  final IconData icon;
  final String title;
  final String detail;
  final bool unlocked;
  final bool selected;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => ListTile(
      onTap: onTap,
      selected: selected,
      selectedTileColor: const Color(0xFFEDE3F8),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(15)),
      contentPadding: const EdgeInsets.symmetric(horizontal: 8),
      leading: Container(
          width: 42,
          height: 42,
          decoration: BoxDecoration(
              color:
                  unlocked ? const Color(0xFFE8F0DF) : const Color(0xFFF0ECF0),
              borderRadius: BorderRadius.circular(14)),
          child: Icon(icon,
              color: unlocked
                  ? const Color(0xFF6C9358)
                  : const Color(0xFFAAA2AC))),
      title: Text(title,
          style: const TextStyle(
              fontWeight: FontWeight.w800, color: Color(0xFF51415D))),
      subtitle: Text(unlocked ? detail : 'Ancora da scoprire',
          style: const TextStyle(fontSize: 12)),
      trailing: Icon(
          selected
              ? Icons.radio_button_checked_rounded
              : unlocked
                  ? Icons.check_circle_rounded
                  : Icons.lock_rounded,
          size: 19,
          color: selected
              ? const Color(0xFF7852C7)
              : unlocked
                  ? const Color(0xFF76A462)
                  : const Color(0xFFB5ACB9)));
}

class _NpubOverlay extends StatefulWidget {
  const _NpubOverlay(
      {required this.current, required this.onClose, required this.onSave});
  final String current;
  final VoidCallback onClose;
  final ValueChanged<String> onSave;
  @override
  State<_NpubOverlay> createState() => _NpubOverlayState();
}

class _NpubOverlayState extends State<_NpubOverlay> {
  late final TextEditingController _controller =
      TextEditingController(text: widget.current);
  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Positioned.fill(
      child: ColoredBox(
          color: const Color(0xAA2B2045),
          child: Align(
              alignment: Alignment.bottomCenter,
              child: _Sheet(
                  child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                    _SheetTitle(
                        title: 'Il tuo mondo',
                        fontSize: 24,
                        onClose: widget.onClose),
                    const SizedBox(height: 5),
                    const Text(
                        'Incolla un npub o un nome@dominio per lasciare che l’attività pubblica nutra il tuo habitat. Niente login, niente scrittura. Lascia vuoto per scollegarti.',
                        style:
                            TextStyle(color: Color(0xFF756A81), height: 1.4)),
                    const SizedBox(height: 17),
                    _IdentityField(
                        controller: _controller,
                        decoration: InputDecoration(
                            prefixIcon: const Icon(Icons.key_rounded),
                            hintText: 'npub1...',
                            filled: true,
                            fillColor: const Color(0xFFF3EEF9),
                            border: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(17),
                                borderSide: BorderSide.none))),
                    const SizedBox(height: 15),
                    SizedBox(
                        width: double.infinity,
                        child: FilledButton(
                            onPressed: () =>
                                widget.onSave(_controller.text.trim()),
                            child: const Text('Collega in sola lettura'))),
                    const SizedBox(height: 4),
                  ])))));
}

class _SettingsOverlay extends StatelessWidget {
  const _SettingsOverlay({
    required this.onClose,
    required this.habitat,
    required this.onHabitat,
    required this.dayPhase,
    required this.onDayPhase,
    required this.weather,
    required this.onWeather,
    required this.identityConnected,
    required this.onIdentity,
    required this.language,
    required this.onLanguage,
    required this.notificationsEnabled,
    required this.onNotifications,
  });
  final VoidCallback onClose;
  final HabitatKind habitat;
  final VoidCallback onHabitat;
  final DayPhase dayPhase;
  final VoidCallback onDayPhase;
  final WeatherKind weather;
  final VoidCallback onWeather;
  final bool identityConnected;
  final VoidCallback onIdentity;
  final String language;
  final VoidCallback onLanguage;
  final bool notificationsEnabled;
  final VoidCallback onNotifications;
  @override
  Widget build(BuildContext context) => Positioned.fill(
      child: ColoredBox(
          color: const Color(0xAA2B2045),
          child: Align(
              alignment: Alignment.bottomCenter,
              child: _Sheet(
                  child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                    _SheetTitle(
                        title: 'Impostazioni', fontSize: 23, onClose: onClose),
                    const SizedBox(height: 9),
                    _SettingRow(
                        icon: Icons.landscape_rounded,
                        label: 'Ambientazione',
                        detail: '${habitat.icon} ${habitat.title}',
                        onTap: onHabitat),
                    _SettingRow(
                        icon: Icons.schedule_rounded,
                        label: 'Momento della giornata',
                        detail: '${dayPhase.icon} ${dayPhase.label}',
                        onTap: onDayPhase),
                    _SettingRow(
                        icon: Icons.cloud_queue_rounded,
                        label: 'Meteo',
                        detail: '${weather.icon} ${weather.label}',
                        onTap: onWeather),
                    _SettingRow(
                        icon: Icons.key_rounded,
                        label: 'Identità Nostr',
                        detail: identityConnected ? 'Collegata' : 'Esploratore',
                        onTap: onIdentity),
                    _SettingRow(
                        icon: Icons.language_rounded,
                        label: 'Lingua',
                        detail: language,
                        onTap: onLanguage),
                    _SettingRow(
                        icon: Icons.notifications_none_rounded,
                        label: 'Notifiche',
                        detail: notificationsEnabled ? 'Attive' : 'Disattivate',
                        onTap: onNotifications),
                    const SizedBox(height: 9),
                    const Center(
                        child: Text(
                            'Zapagotchi · costruito per restare leggero',
                            style: TextStyle(
                                fontSize: 11, color: Color(0xFF9A8FA2)))),
                  ])))));
}

class _SettingRow extends StatelessWidget {
  const _SettingRow(
      {required this.icon, required this.label, this.detail, this.onTap});
  final IconData icon;
  final String label;
  final String? detail;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => ListTile(
      onTap: onTap,
      contentPadding: EdgeInsets.zero,
      leading: Icon(icon, color: const Color(0xFF7852C7)),
      title: Text(label,
          style: const TextStyle(
              fontWeight: FontWeight.w700, color: Color(0xFF51415D))),
      trailing: detail != null
          ? Text(detail!,
              style: const TextStyle(fontSize: 12, color: Color(0xFF95899B)))
          : const Icon(Icons.chevron_right_rounded, color: Color(0xFFB3A8B6)));
}

class _SheetTitle extends StatelessWidget {
  const _SheetTitle(
      {required this.title, required this.fontSize, required this.onClose});
  final String title;
  final double fontSize;
  final VoidCallback onClose;
  @override
  Widget build(BuildContext context) => Row(children: [
        Expanded(
            child: Text(title,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                    fontSize: fontSize,
                    fontWeight: FontWeight.w900,
                    color: const Color(0xFF28213F)))),
        IconButton(
            onPressed: onClose,
            tooltip: 'Chiudi',
            icon: const Icon(Icons.close_rounded))
      ]);
}

/// Bottom sheet chrome. It is a [Material], so the list tiles and ink wells
/// inside paint their highlight and ripples on the sheet instead of behind
/// it. Content scrolls rather than overflowing in landscape or with large
/// fonts; modal sheets with a text field also lift above the keyboard, which
/// a modal route does not do on its own.
class _Sheet extends StatelessWidget {
  const _Sheet(
      {required this.child,
      this.scrollable = true,
      this.avoidKeyboard = false});
  final Widget child;
  final bool scrollable;
  final bool avoidKeyboard;
  @override
  Widget build(BuildContext context) => SizedBox(
      width: double.infinity,
      child: Material(
          color: const Color(0xFFFFFCFA),
          shape: const RoundedRectangleBorder(
              borderRadius: BorderRadius.vertical(top: Radius.circular(30))),
          child: Padding(
              padding: EdgeInsets.fromLTRB(
                  22,
                  13,
                  22,
                  22 +
                      MediaQuery.paddingOf(context).bottom +
                      (avoidKeyboard
                          ? MediaQuery.viewInsetsOf(context).bottom
                          : 0)),
              child:
                  scrollable ? SingleChildScrollView(child: child) : child)));
}

class _RenameSheet extends StatefulWidget {
  const _RenameSheet({required this.initialName, required this.onSave});
  final String initialName;
  final ValueChanged<String> onSave;
  @override
  State<_RenameSheet> createState() => _RenameSheetState();
}

class _RenameSheetState extends State<_RenameSheet> {
  // Owned here so it is disposed with the field, after the exit animation.
  late final _controller = TextEditingController(text: widget.initialName);

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => _Sheet(
        avoidKeyboard: true,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const _SheetHandle(),
            const Text('Come si chiama?',
                style: TextStyle(
                    fontSize: 23,
                    fontWeight: FontWeight.w800,
                    color: Color(0xFF28213F))),
            const SizedBox(height: 8),
            const Text('Un nome piccolo per una personalità enorme.',
                style: TextStyle(color: Color(0xFF756A81))),
            const SizedBox(height: 20),
            TextField(
                controller: _controller,
                autofocus: true,
                maxLength: 16,
                decoration: InputDecoration(
                    filled: true,
                    fillColor: const Color(0xFFF3EEF9),
                    hintText: 'Ziggy',
                    border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(18),
                        borderSide: BorderSide.none))),
            const SizedBox(height: 4),
            SizedBox(
                width: double.infinity,
                child: FilledButton(
                    onPressed: () {
                      final name = _controller.text.trim();
                      if (name.isNotEmpty) widget.onSave(name);
                      Navigator.pop(context);
                    },
                    child: const Text('Salva il nome'))),
          ],
        ),
      );
}

class _ChoiceSheet<T> extends StatelessWidget {
  const _ChoiceSheet({
    required this.title,
    required this.values,
    required this.selected,
    required this.label,
    required this.onSelected,
  });
  final String title;
  final List<T> values;
  final T selected;
  final String Function(T value) label;
  final ValueChanged<T> onSelected;

  @override
  Widget build(BuildContext context) => _Sheet(
        scrollable: false,
        child: ConstrainedBox(
          constraints: BoxConstraints(
              maxHeight: MediaQuery.sizeOf(context).height * .68),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const _SheetHandle(),
              Text(title,
                  style: const TextStyle(
                      fontSize: 23,
                      fontWeight: FontWeight.w900,
                      color: Color(0xFF28213F))),
              const SizedBox(height: 8),
              Expanded(
                child: ListView.builder(
                  itemCount: values.length,
                  itemBuilder: (context, index) {
                    final value = values[index];
                    final isSelected = value == selected;
                    return ListTile(
                      contentPadding: EdgeInsets.zero,
                      onTap: () => onSelected(value),
                      title: Text(label(value),
                          style: const TextStyle(
                              color: Color(0xFF51415D),
                              fontWeight: FontWeight.w700)),
                      trailing: Icon(
                          isSelected
                              ? Icons.radio_button_checked_rounded
                              : Icons.radio_button_off_rounded,
                          color: isSelected
                              ? const Color(0xFF7852C7)
                              : const Color(0xFFB5ACB9)),
                    );
                  },
                ),
              ),
            ],
          ),
        ),
      );
}

class _SheetHandle extends StatelessWidget {
  const _SheetHandle();
  @override
  Widget build(BuildContext context) => Center(
      child: Container(
          width: 50,
          height: 5,
          margin: const EdgeInsets.only(bottom: 18),
          decoration: BoxDecoration(
              color: const Color(0xFFE3DAE8),
              borderRadius: BorderRadius.circular(8))));
}

class _Toast extends StatelessWidget {
  const _Toast({required this.text});
  final String text;
  @override
  Widget build(BuildContext context) => Positioned(
      top: 77,
      left: 36,
      right: 36,
      child: Center(
          child: DecoratedBox(
              decoration: BoxDecoration(
                  color: const Color(0xEE33264C),
                  borderRadius: BorderRadius.circular(20)),
              child: Padding(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 17, vertical: 11),
                  child: Text(text,
                      style: const TextStyle(
                          color: Colors.white,
                          fontWeight: FontWeight.w700,
                          fontSize: 12))))));
}

/// All 24 official EU languages, plus Chinese, Japanese and Russian. The
/// device's language is selected at first launch; users can override it later.
enum AppLanguage {
  bg('bg', 'Български'),
  hr('hr', 'Hrvatski'),
  cs('cs', 'Čeština'),
  da('da', 'Dansk'),
  nl('nl', 'Nederlands'),
  en('en', 'English'),
  et('et', 'Eesti'),
  fi('fi', 'Suomi'),
  fr('fr', 'Français'),
  de('de', 'Deutsch'),
  el('el', 'Ελληνικά'),
  hu('hu', 'Magyar'),
  ga('ga', 'Gaeilge'),
  it('it', 'Italiano'),
  lv('lv', 'Latviešu'),
  lt('lt', 'Lietuvių'),
  mt('mt', 'Malti'),
  pl('pl', 'Polski'),
  pt('pt', 'Português'),
  ro('ro', 'Română'),
  sk('sk', 'Slovenčina'),
  sl('sl', 'Slovenščina'),
  es('es', 'Español'),
  sv('sv', 'Svenska'),
  zh('zh', '中文'),
  ja('ja', '日本語'),
  ru('ru', 'Русский');

  const AppLanguage(this.code, this.nativeName);
  final String code;
  final String nativeName;
  Locale get locale => Locale(code);
  static AppLanguage fromLocale(Locale locale) => AppLanguage.values.firstWhere(
      (language) => language.code == locale.languageCode,
      orElse: () => AppLanguage.en);
}
