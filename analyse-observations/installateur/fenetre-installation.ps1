# Observ’IA — fenêtre d'installation animée (WPF, Windows PowerShell 5.1)
# Lancée par l'installateur (Inno Setup) une fois l'application copiée. Elle installe le reste dans le kit :
#   1. reprise d'une version précédente (IA et données), contrôle de l'espace disque ;
#   2. IA locale : Ollama portable, Node.js et Python portables (fichiers officiels, contrôlés par SHA-256) ;
#   3. modèle d'IA choisi selon la carte graphique (ministral-3:8b avec 6 Go de mémoire vidéo, sinon ministral-3:3b) ;
#   4. transcription des réunions : Whisper (script du kit installer-transcription.ps1) ;
#   5. icône « Observ’IA » sur le Bureau (script du kit raccourci-bureau.ps1).
# Une installation interrompue reprend où elle s'était arrêtée (téléchargements partiels conservés).
# Paramètres :
#   -Kit        : dossier du kit installé (…\Kit Campus IAles\kit-campus-iales-v<version>)
#   -Cache      : dossier contenant déjà des fichiers à télécharger (clé USB, essais) ; contrôlés par SHA-256
#   -Modele     : impose le modèle d'IA (essais)
#   -Apercu     : simule les étapes (aucune installation), pour présenter la fenêtre
#   -Auto       : lance l'installation sans attendre le clic et ferme la fenêtre à la fin (essais)
#   -CaptureDir : enregistre une image de chaque écran (contrôle visuel)
param(
  [string]$Kit = (Join-Path (Split-Path -Parent $PSScriptRoot) "kit"),
  [string]$Cache = "",
  [string]$Modele = "",
  [switch]$Apercu,
  [switch]$Auto,
  [string]$CaptureDir
)
# Lancé depuis PowerShell 7, Windows PowerShell 5.1 hériterait de ses modules (incompatibles) : on ne garde que ceux de Windows PowerShell.
if ($PSVersionTable.PSVersion.Major -le 5 -and $env:PSModulePath) { $env:PSModulePath = (($env:PSModulePath -split ";") | Where-Object { $_ -match "WindowsPowerShell" }) -join ";" }
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName PresentationFramework, PresentationCore, WindowsBase, System.Xaml

$Kit = [IO.Path]::GetFullPath($Kit).TrimEnd('\')
$Racine = Split-Path -Parent $Kit
$Version = try { (Get-Content -LiteralPath (Join-Path $Kit "VERSION") -Raw -Encoding UTF8).Trim() } catch { "" }
$assets = Join-Path $Kit "application\assets"
$logo = Join-Path $assets "logo-iales.png"
$photo = Join-Path $assets "ales-gardon.jpg"
$log = Join-Path $Racine "installation\installation.log"
New-Item -ItemType Directory -Force -Path (Split-Path $log) | Out-Null

# Modèle d'IA selon la carte graphique (même grille que l'onglet Installation du kit)
function Choisir-Modele {
  try {
    $smi = Get-Command nvidia-smi -ErrorAction SilentlyContinue
    if ($smi) {
      $mo = (& $smi.Source --query-gpu=memory.total --format=csv,noheader,nounits 2>$null | ForEach-Object { [int]("$_".Trim()) } | Measure-Object -Maximum).Maximum
      if ($mo -ge 6000) { return "ministral-3:8b" }
    }
  } catch { }
  "ministral-3:3b"
}
if (-not $Modele) { $Modele = Choisir-Modele }
$TailleModele = @{ "ministral-3:3b" = "3 Go"; "ministral-3:8b" = "6 Go" }[$Modele]; if (-not $TailleModele) { $TailleModele = "plusieurs Go" }
$PourQui = if ($Modele -eq "ministral-3:8b") { "adapté à votre carte graphique" } else { "adapté à un ordinateur sans grande carte graphique" }

[xml]$xaml = @"
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="Installation — Observ’IA (Campus IAlès)" Width="1180" Height="720" WindowStartupLocation="CenterScreen"
        WindowStyle="None" AllowsTransparency="True" Background="Transparent" ResizeMode="NoResize"
        FontFamily="Segoe UI" TextOptions.TextFormattingMode="Display" UseLayoutRounding="True">
  <Window.Resources>
    <SolidColorBrush x:Key="Navy" Color="#0B1424"/>
    <SolidColorBrush x:Key="Ink" Color="#F3F6FB"/>
    <SolidColorBrush x:Key="Muted" Color="#9AA8BD"/>
    <SolidColorBrush x:Key="Line" Color="#22324A"/>
    <SolidColorBrush x:Key="Cyan" Color="#00E5FF"/>
    <Style x:Key="Btn" TargetType="Button">
      <Setter Property="Foreground" Value="#04121F"/><Setter Property="Background" Value="#00E5FF"/>
      <Setter Property="FontSize" Value="15"/><Setter Property="FontWeight" Value="SemiBold"/>
      <Setter Property="Padding" Value="26,12"/><Setter Property="Cursor" Value="Hand"/>
      <Setter Property="Template"><Setter.Value>
        <ControlTemplate TargetType="Button">
          <Border x:Name="b" CornerRadius="10" Background="{TemplateBinding Background}" Padding="{TemplateBinding Padding}" RenderTransformOrigin="0.5,0.5">
            <Border.RenderTransform><ScaleTransform x:Name="s" ScaleX="1" ScaleY="1"/></Border.RenderTransform>
            <Border.Effect><DropShadowEffect x:Name="glow" Color="#00E5FF" BlurRadius="18" ShadowDepth="0" Opacity="0.35"/></Border.Effect>
            <ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/>
          </Border>
          <ControlTemplate.Triggers>
            <Trigger Property="IsMouseOver" Value="True">
              <Trigger.EnterActions><BeginStoryboard><Storyboard>
                <DoubleAnimation Storyboard.TargetName="s" Storyboard.TargetProperty="ScaleX" To="1.04" Duration="0:0:0.15"/>
                <DoubleAnimation Storyboard.TargetName="s" Storyboard.TargetProperty="ScaleY" To="1.04" Duration="0:0:0.15"/>
                <DoubleAnimation Storyboard.TargetName="glow" Storyboard.TargetProperty="Opacity" To="0.75" Duration="0:0:0.15"/>
              </Storyboard></BeginStoryboard></Trigger.EnterActions>
              <Trigger.ExitActions><BeginStoryboard><Storyboard>
                <DoubleAnimation Storyboard.TargetName="s" Storyboard.TargetProperty="ScaleX" To="1" Duration="0:0:0.2"/>
                <DoubleAnimation Storyboard.TargetName="s" Storyboard.TargetProperty="ScaleY" To="1" Duration="0:0:0.2"/>
                <DoubleAnimation Storyboard.TargetName="glow" Storyboard.TargetProperty="Opacity" To="0.35" Duration="0:0:0.2"/>
              </Storyboard></BeginStoryboard></Trigger.ExitActions>
            </Trigger>
            <Trigger Property="IsEnabled" Value="False"><Setter TargetName="b" Property="Opacity" Value="0.45"/></Trigger>
          </ControlTemplate.Triggers>
        </ControlTemplate>
      </Setter.Value></Setter>
    </Style>
    <Style x:Key="Champ" TargetType="TextBox">
      <Setter Property="Background" Value="#0E1A2E"/><Setter Property="Foreground" Value="#F3F6FB"/><Setter Property="BorderBrush" Value="#2C4266"/>
      <Setter Property="BorderThickness" Value="1.5"/><Setter Property="Padding" Value="8,6"/><Setter Property="FontSize" Value="14"/><Setter Property="CaretBrush" Value="#00E5FF"/>
      <Setter Property="Margin" Value="0,4,0,12"/>
    </Style>
    <Style x:Key="Lib" TargetType="TextBlock"><Setter Property="Foreground" Value="#B7C3D6"/><Setter Property="FontSize" Value="12.5"/><Setter Property="FontWeight" Value="SemiBold"/></Style>
    <Style x:Key="Ghost" TargetType="Button" BasedOn="{StaticResource Btn}">
      <Setter Property="Background" Value="#14213A"/><Setter Property="Foreground" Value="#DCE4F0"/>
    </Style>
  </Window.Resources>

  <Border CornerRadius="16" Background="{StaticResource Navy}" BorderBrush="#2A3B57" BorderThickness="1" Margin="18">
    <Border.Effect><DropShadowEffect BlurRadius="28" ShadowDepth="0" Opacity="0.55"/></Border.Effect>
    <Grid x:Name="Root" ClipToBounds="True">
      <Grid.ColumnDefinitions><ColumnDefinition Width="430"/><ColumnDefinition Width="*"/></Grid.ColumnDefinitions>

      <!-- Panneau photo d'Alès -->
      <Grid Grid.Column="0" ClipToBounds="True">
        <Grid.Clip><RectangleGeometry Rect="0,0,460,682" RadiusX="15" RadiusY="15"/></Grid.Clip>
        <Rectangle><Rectangle.Fill><ImageBrush x:Name="Photo" Stretch="UniformToFill">
          <ImageBrush.RelativeTransform><ScaleTransform x:Name="PhotoZoom" CenterX="0.5" CenterY="0.5" ScaleX="1.08" ScaleY="1.08"/></ImageBrush.RelativeTransform>
        </ImageBrush></Rectangle.Fill></Rectangle>
        <Rectangle><Rectangle.Fill><LinearGradientBrush StartPoint="0,0" EndPoint="0,1">
          <GradientStop Color="#C00B1424" Offset="0"/><GradientStop Color="#550B1424" Offset="0.45"/><GradientStop Color="#F20B1424" Offset="1"/>
        </LinearGradientBrush></Rectangle.Fill></Rectangle>
        <Border Background="White" CornerRadius="12" Padding="16,10" HorizontalAlignment="Left" VerticalAlignment="Top" Margin="34,34,0,0">
          <Image x:Name="Logo" Height="56"/>
        </Border>
        <StackPanel VerticalAlignment="Bottom" Margin="34,0,30,36">
          <TextBlock Text="CAMPUS IALÈS · ENQUÊTE PUBLIQUE" Foreground="#9BEFFF" FontSize="11.5" FontWeight="SemiBold"/>
          <TextBlock Text="Observ’IA" Foreground="White" FontSize="38" FontWeight="Bold" TextWrapping="Wrap" Margin="0,6,0,0"/>
          <TextBlock Text="Le poste de travail du commissaire enquêteur, 100 % sur votre ordinateur." Foreground="#C9D4E5" FontSize="14.5" TextWrapping="Wrap" Margin="0,6,0,0"/>
          <Border Height="3" CornerRadius="2" Margin="0,18,0,0" Width="150" HorizontalAlignment="Left">
            <Border.Background><LinearGradientBrush StartPoint="0,0" EndPoint="1,0">
              <GradientStop Color="#00E5FF" Offset="0"/><GradientStop Color="#2D7BFF" Offset="0.3"/><GradientStop Color="#14B8A6" Offset="0.55"/><GradientStop Color="#FF6B00" Offset="0.8"/><GradientStop Color="#F5B700" Offset="1"/>
            </LinearGradientBrush></Border.Background>
          </Border>
          <TextBlock Text="Photo : Alès, le Gardon et son vieux pont — K. Golik, CC BY-SA 4.0" Foreground="#7F8DA3" FontSize="10" Margin="0,12,0,0"/>
        </StackPanel>
      </Grid>

      <!-- Liseré animé -->
      <Border Grid.ColumnSpan="2" Height="3" VerticalAlignment="Top" CornerRadius="16,16,0,0">
        <Border.Background><LinearGradientBrush StartPoint="0,0" EndPoint="1,0" SpreadMethod="Repeat">
          <LinearGradientBrush.RelativeTransform><TranslateTransform x:Name="Shimmer" X="0"/></LinearGradientBrush.RelativeTransform>
          <GradientStop Color="#00E5FF" Offset="0"/><GradientStop Color="#2D7BFF" Offset="0.25"/><GradientStop Color="#14B8A6" Offset="0.5"/><GradientStop Color="#FF6B00" Offset="0.75"/><GradientStop Color="#00E5FF" Offset="1"/>
        </LinearGradientBrush></Border.Background>
      </Border>

      <!-- Barre de titre -->
      <Grid Grid.Column="1" x:Name="TitleBar" Height="56" VerticalAlignment="Top" Background="Transparent">
        <TextBlock x:Name="TitreFenetre" Text="Installation" Foreground="{StaticResource Muted}" FontSize="12.5" VerticalAlignment="Center" Margin="44,6,0,0"/>
        <Button x:Name="BtnClose" Content="✕" HorizontalAlignment="Right" VerticalAlignment="Center" Margin="0,6,18,0" Width="34" Height="34"
                Foreground="#9AA8BD" Background="Transparent" BorderThickness="0" FontSize="14" Cursor="Hand"/>
      </Grid>

      <!-- ÉCRAN 1 : accueil -->
      <Grid Grid.Column="1" x:Name="Welcome" Margin="44,70,48,36">
        <Grid.RowDefinitions><RowDefinition Height="Auto"/><RowDefinition Height="Auto"/><RowDefinition Height="*"/><RowDefinition Height="Auto"/></Grid.RowDefinitions>
        <StackPanel x:Name="W1">
          <TextBlock Text="Bienvenue" Foreground="{StaticResource Cyan}" FontSize="14" FontWeight="SemiBold"/>
          <TextBlock Text="Installons votre kit d'analyse des observations" Foreground="{StaticResource Ink}" FontSize="31" FontWeight="Bold" TextWrapping="Wrap" Margin="0,6,0,0"/>
          <TextBlock x:Name="Pour" Foreground="{StaticResource Muted}" FontSize="15" Margin="0,10,0,0" TextWrapping="Wrap"/>
        </StackPanel>
        <UniformGrid Grid.Row="1" Columns="3" Margin="0,28,0,0" x:Name="W2">
          <Border CornerRadius="12" Background="#111D33" BorderBrush="{StaticResource Line}" BorderThickness="1" Padding="18" Margin="0,0,10,0">
            <StackPanel><TextBlock Text="🔒" FontSize="22"/><TextBlock Text="100 % local" Foreground="{StaticResource Ink}" FontSize="16" FontWeight="SemiBold" Margin="0,10,0,0"/>
            <TextBlock Text="Les observations restent sur ce poste. Rien n'est envoyé sur Internet." Foreground="{StaticResource Muted}" FontSize="12.5" TextWrapping="Wrap" Margin="0,4,0,0"/></StackPanel>
          </Border>
          <Border CornerRadius="12" Background="#111D33" BorderBrush="{StaticResource Line}" BorderThickness="1" Padding="18" Margin="5,0,5,0">
            <StackPanel><TextBlock Text="✨" FontSize="22"/><TextBlock Text="IA et transcription" Foreground="{StaticResource Ink}" FontSize="16" FontWeight="SemiBold" Margin="0,10,0,0"/>
            <TextBlock Text="Une IA locale choisie pour votre ordinateur, et la transcription des réunions publiques." Foreground="{StaticResource Muted}" FontSize="12.5" TextWrapping="Wrap" Margin="0,4,0,0"/></StackPanel>
          </Border>
          <Border CornerRadius="12" Background="#111D33" BorderBrush="{StaticResource Line}" BorderThickness="1" Padding="18" Margin="10,0,0,0">
            <StackPanel><TextBlock Text="⏱" FontSize="22"/><TextBlock Text="Tout s'installe seul" Foreground="{StaticResource Ink}" FontSize="16" FontWeight="SemiBold" Margin="0,10,0,0"/>
            <TextBlock Text="Aucun réglage, aucun droit d'administrateur. Internet n'est utile que pendant l'installation." Foreground="{StaticResource Muted}" FontSize="12.5" TextWrapping="Wrap" Margin="0,4,0,0"/></StackPanel>
          </Border>
        </UniformGrid>
        <Border Grid.Row="2" x:Name="W3" VerticalAlignment="Top" Margin="0,22,0,0" CornerRadius="10" Background="#0E1A2E" BorderBrush="{StaticResource Line}" BorderThickness="1" Padding="16,12">
          <TextBlock x:Name="CeQui" Foreground="#B7C3D6" FontSize="12.5" TextWrapping="Wrap" LineHeight="19"/>
        </Border>
        <StackPanel Grid.Row="3" Orientation="Horizontal" HorizontalAlignment="Right" x:Name="W4">
          <Button x:Name="BtnCancel" Content="Annuler" Style="{StaticResource Ghost}" Margin="0,0,12,0"/>
          <Button x:Name="BtnInstall" Content="Installer  →" Style="{StaticResource Btn}"/>
        </StackPanel>
      </Grid>

      <!-- ÉCRAN 1 bis : coordonnées du commissaire enquêteur -->
      <Grid Grid.Column="1" x:Name="Profil" Margin="44,56,48,30" Visibility="Collapsed">
        <Grid.RowDefinitions><RowDefinition Height="Auto"/><RowDefinition Height="*"/><RowDefinition Height="Auto"/></Grid.RowDefinitions>
        <StackPanel>
          <TextBlock Text="Vos coordonnées" Foreground="{StaticResource Cyan}" FontSize="14" FontWeight="SemiBold"/>
          <TextBlock Text="Commissaire enquêteur" Foreground="{StaticResource Ink}" FontSize="26" FontWeight="Bold" Margin="0,4,0,0"/>
          <TextBlock Foreground="{StaticResource Muted}" FontSize="13" TextWrapping="Wrap" Margin="0,6,0,14" Text="Votre nom figurera sur la page de garde et en pied de page des procès-verbaux ; vos coordonnées sur la page de garde si vous le souhaitez. Ces informations restent sur ce poste. Vous pourrez les modifier dans le kit (Procès-verbal de synthèse › Fiche de l'enquête)."/>
        </StackPanel>
        <ScrollViewer Grid.Row="1" VerticalScrollBarVisibility="Auto">
          <Grid>
            <Grid.ColumnDefinitions><ColumnDefinition Width="*"/><ColumnDefinition Width="18"/><ColumnDefinition Width="*"/></Grid.ColumnDefinitions>
            <StackPanel Grid.Column="0">
              <TextBlock Text="Civilité" Style="{StaticResource Lib}"/>
              <StackPanel Orientation="Horizontal" Margin="0,8,0,16">
                <RadioButton x:Name="PMadame" GroupName="Civ" Content="Madame" Foreground="#F3F6FB" FontSize="14" Margin="0,0,24,0"/>
                <RadioButton x:Name="PMonsieur" GroupName="Civ" Content="Monsieur" Foreground="#F3F6FB" FontSize="14"/>
              </StackPanel>
              <TextBlock Text="Prénom et nom *" Style="{StaticResource Lib}"/>
              <TextBox x:Name="PNom" Style="{StaticResource Champ}"/>
              <TextBlock Text="Qualité / profession" Style="{StaticResource Lib}"/>
              <TextBox x:Name="PQualite" Style="{StaticResource Champ}"/>
            </StackPanel>
            <StackPanel Grid.Column="2">
              <TextBlock Text="Adresse postale" Style="{StaticResource Lib}"/>
              <TextBox x:Name="PAdresse" Style="{StaticResource Champ}" AcceptsReturn="True" Height="62" TextWrapping="Wrap" VerticalScrollBarVisibility="Auto"/>
              <TextBlock Text="Téléphone" Style="{StaticResource Lib}"/>
              <TextBox x:Name="PTelephone" Style="{StaticResource Champ}"/>
              <TextBlock Text="Courriel" Style="{StaticResource Lib}"/>
              <TextBox x:Name="PCourriel" Style="{StaticResource Champ}"/>
            </StackPanel>
          </Grid>
        </ScrollViewer>
        <StackPanel Grid.Row="2" Margin="0,4,0,0">
          <CheckBox x:Name="PCouverture" IsChecked="True" Foreground="#B7C3D6" FontSize="13" Margin="0,0,0,14" Content="Faire figurer mes coordonnées (adresse, téléphone, courriel) sur la page de garde"/>
          <StackPanel Orientation="Horizontal" HorizontalAlignment="Right">
            <Button x:Name="BtnRetour" Content="←  Retour" Style="{StaticResource Ghost}" Margin="0,0,12,0"/>
            <Button x:Name="BtnLancer" Content="Lancer l'installation  →" Style="{StaticResource Btn}"/>
          </StackPanel>
        </StackPanel>
      </Grid>

      <!-- ÉCRAN 2 : progression -->
      <Grid Grid.Column="1" x:Name="Progress" Margin="44,70,48,36" Visibility="Collapsed">
        <Grid.RowDefinitions><RowDefinition Height="Auto"/><RowDefinition Height="*"/><RowDefinition Height="Auto"/></Grid.RowDefinitions>
        <StackPanel>
          <TextBlock Text="Installation en cours" Foreground="{StaticResource Cyan}" FontSize="14" FontWeight="SemiBold"/>
          <TextBlock x:Name="ProgTitle" Text="Préparation du poste" Foreground="{StaticResource Ink}" FontSize="31" FontWeight="Bold" Margin="0,6,0,0"/>
          <TextBlock Text="Vous pouvez laisser cette fenêtre ouverte et faire autre chose." Foreground="{StaticResource Muted}" FontSize="14.5" Margin="0,8,0,0"/>
        </StackPanel>
        <StackPanel Grid.Row="1" x:Name="Steps" Margin="0,26,0,0"/>
        <StackPanel Grid.Row="2">
          <Grid>
            <TextBlock x:Name="Detail" Foreground="#8696AE" FontSize="12" FontFamily="Cascadia Mono, Consolas" TextTrimming="CharacterEllipsis" Margin="0,0,70,0"/>
            <TextBlock x:Name="Pct" Text="0 %" Foreground="{StaticResource Ink}" FontSize="15" FontWeight="SemiBold" HorizontalAlignment="Right"/>
          </Grid>
          <Border Height="8" CornerRadius="4" Background="#16233A" Margin="0,10,0,0" x:Name="Track">
            <Border x:Name="Bar" HorizontalAlignment="Left" Width="0" CornerRadius="4">
              <Border.Background><LinearGradientBrush StartPoint="0,0" EndPoint="1,0">
                <GradientStop Color="#00E5FF" Offset="0"/><GradientStop Color="#2D7BFF" Offset="0.5"/><GradientStop Color="#14B8A6" Offset="1"/>
              </LinearGradientBrush></Border.Background>
              <Border.Effect><DropShadowEffect Color="#00E5FF" BlurRadius="12" ShadowDepth="0" Opacity="0.6"/></Border.Effect>
            </Border>
          </Border>
        </StackPanel>
      </Grid>

      <!-- ÉCRAN 3 : terminé -->
      <Grid Grid.Column="1" x:Name="Done" Margin="44,70,48,36" Visibility="Collapsed">
        <Grid.RowDefinitions><RowDefinition Height="*"/><RowDefinition Height="Auto"/></Grid.RowDefinitions>
        <StackPanel VerticalAlignment="Center">
          <Grid Width="96" Height="96" HorizontalAlignment="Left" x:Name="DoneBadge" RenderTransformOrigin="0.5,0.5">
            <Grid.RenderTransform><ScaleTransform x:Name="BadgeScale" ScaleX="0" ScaleY="0"/></Grid.RenderTransform>
            <Ellipse x:Name="BadgeCircle" Fill="#1222C55E" Stroke="#22C55E" StrokeThickness="3"/>
            <Path x:Name="BadgeMark" Data="M 28,50 L 43,65 L 70,34" Stroke="#22C55E" StrokeThickness="6" StrokeStartLineCap="Round" StrokeEndLineCap="Round" StrokeLineJoin="Round"
                  StrokeDashArray="60" StrokeDashOffset="60"/>
          </Grid>
          <TextBlock x:Name="DoneTitle" Text="Tout est prêt !" Foreground="{StaticResource Ink}" FontSize="34" FontWeight="Bold" TextWrapping="Wrap" Margin="0,24,0,0"/>
          <TextBlock x:Name="DoneSub" Foreground="{StaticResource Muted}" FontSize="15" TextWrapping="Wrap" Margin="0,10,0,0" MaxWidth="600" HorizontalAlignment="Left"/>
          <StackPanel x:Name="Tips" Margin="0,24,0,0"/>
        </StackPanel>
        <StackPanel Grid.Row="1" Orientation="Horizontal" HorizontalAlignment="Right">
          <Button x:Name="BtnLog" Content="Voir le journal" Style="{StaticResource Ghost}" Margin="0,0,12,0" Visibility="Collapsed"/>
          <Button x:Name="BtnFinish" Content="Fermer" Style="{StaticResource Ghost}" Margin="0,0,12,0"/>
          <Button x:Name="BtnLaunch" Content="Ouvrir Observ’IA  →" Style="{StaticResource Btn}"/>
        </StackPanel>
      </Grid>
    </Grid>
  </Border>
</Window>
"@

$win = [Windows.Markup.XamlReader]::Load((New-Object System.Xml.XmlNodeReader $xaml))
function E($n) { $win.FindName($n) }
function Bmp($path) { if (-not (Test-Path $path)) { return $null }; $b = New-Object Windows.Media.Imaging.BitmapImage; $b.BeginInit(); $b.CacheOption = "OnLoad"; $b.UriSource = [Uri]$path; $b.EndInit(); $b.Freeze(); $b }
(E "Photo").ImageSource = Bmp $photo
(E "Logo").Source = Bmp $logo
(E "TitreFenetre").Text = "Installation · version $Version"
(E "Pour").Text = "Pour les commissaires enquêteurs · Campus IAlès en Occitanie"
$ce = E "CeQui"
$r = New-Object Windows.Documents.Run "Ce qui sera installé : "; $r.FontWeight = "SemiBold"; $r.Foreground = "#DCE4F0"; $ce.Inlines.Add($r)
$ce.Inlines.Add("l'application, l'IA locale Ollama et le modèle $Modele ($TailleModele, $PourQui), puis la transcription des réunions (570 Mo). Environ $(if ($Modele -eq 'ministral-3:8b') { '9' } else { '6' }) Go à télécharger : comptez 20 à 60 minutes selon votre connexion.")
$ce.Inlines.Add((New-Object Windows.Documents.LineBreak))
$r2 = New-Object Windows.Documents.Run "Installation dans votre profil Windows, hors OneDrive. Vos dossiers de travail sont conservés à la désinstallation."; $r2.Foreground = "#7F8DA3"; $ce.Inlines.Add($r2)

# ───────── Animations utilitaires
function Anim($from, $to, $ms, $ease = $true) {
  $a = New-Object Windows.Media.Animation.DoubleAnimation
  if ($null -ne $from) { $a.From = $from }; $a.To = $to; $a.Duration = [Windows.Duration][TimeSpan]::FromMilliseconds($ms)
  if ($ease) { $e = New-Object Windows.Media.Animation.CubicEase; $e.EasingMode = "EaseOut"; $a.EasingFunction = $e }
  $a
}
function Entree($el, $delayMs = 0, $dy = 18) {
  $tt = New-Object Windows.Media.TranslateTransform 0, $dy; $el.RenderTransform = $tt; $el.Opacity = 0
  $o = Anim 0 1 520; $o.BeginTime = [TimeSpan]::FromMilliseconds($delayMs)
  $y = Anim $dy 0 620; $y.BeginTime = [TimeSpan]::FromMilliseconds($delayMs)
  $el.BeginAnimation([Windows.UIElement]::OpacityProperty, $o)
  $tt.BeginAnimation([Windows.Media.TranslateTransform]::YProperty, $y)
}
function Montrer($name) {
  foreach ($n in "Welcome", "Profil", "Progress", "Done") { (E $n).Visibility = if ($n -eq $name) { "Visible" } else { "Collapsed" } }
  Entree (E $name) 0 24
}

# Liseré qui défile + zoom lent sur la photo
$sh = Anim 0 1 3800 $false; $sh.RepeatBehavior = [Windows.Media.Animation.RepeatBehavior]::Forever
(E "Shimmer").BeginAnimation([Windows.Media.TranslateTransform]::XProperty, $sh)
$z = Anim 1.08 1.0 14000; (E "PhotoZoom").BeginAnimation([Windows.Media.ScaleTransform]::ScaleXProperty, $z); (E "PhotoZoom").BeginAnimation([Windows.Media.ScaleTransform]::ScaleYProperty, $z)

(E "TitleBar").Add_MouseLeftButtonDown({ $win.DragMove() })
$etat = @{ Phase = "welcome" }

# ───────── Étapes (liste animée)
$steps = @(
  @{ T = "Application du kit"; S = "Version $Version · reprise d'une installation précédente s'il y en a une"; W = 3 },
  @{ T = "IA locale"; S = "Ollama portable (1,6 Go), avec Node.js et Python portables"; W = 25 },
  @{ T = "Modèle d'IA"; S = "$Modele ($TailleModele), $PourQui"; W = 48 },
  @{ T = "Transcription des réunions"; S = "Whisper et son modèle pour le français (570 Mo)"; W = 20 },
  @{ T = "Icône sur le Bureau"; S = "« Observ’IA »"; W = 4 }
)
$rows = @()
foreach ($s in $steps) {
  $g = New-Object Windows.Controls.Grid; $g.Margin = "0,0,0,14"
  $c1 = New-Object Windows.Controls.ColumnDefinition; $c1.Width = "44"; $g.ColumnDefinitions.Add($c1); $g.ColumnDefinitions.Add((New-Object Windows.Controls.ColumnDefinition))
  $icon = New-Object Windows.Controls.Grid; $icon.Width = 28; $icon.Height = 28; $icon.HorizontalAlignment = "Left"; $icon.VerticalAlignment = "Top"; $icon.Margin = "0,2,0,0"
  $ring = New-Object Windows.Shapes.Ellipse; $ring.Stroke = "#2A3B57"; $ring.StrokeThickness = 2; $icon.Children.Add($ring) | Out-Null
  $arc = New-Object Windows.Shapes.Path; $arc.Data = [Windows.Media.Geometry]::Parse("M 14,1 A 13,13 0 0 1 27,14"); $arc.Stroke = "#00E5FF"; $arc.StrokeThickness = 3; $arc.StrokeStartLineCap = "Round"; $arc.StrokeEndLineCap = "Round"
  $arc.RenderTransformOrigin = "0.5,0.5"; $rot = New-Object Windows.Media.RotateTransform; $arc.RenderTransform = $rot; $arc.Visibility = "Collapsed"; $icon.Children.Add($arc) | Out-Null
  $ok = New-Object Windows.Controls.Border; $ok.CornerRadius = 14; $ok.Background = "#22C55E"; $ok.Visibility = "Collapsed"; $ok.RenderTransformOrigin = "0.5,0.5"
  $okS = New-Object Windows.Media.ScaleTransform 1, 1; $ok.RenderTransform = $okS
  $okT = New-Object Windows.Controls.TextBlock; $okT.Text = "✓"; $okT.Foreground = "White"; $okT.FontWeight = "Bold"; $okT.FontSize = 15; $okT.HorizontalAlignment = "Center"; $okT.VerticalAlignment = "Center"; $ok.Child = $okT
  $icon.Children.Add($ok) | Out-Null
  $txt = New-Object Windows.Controls.StackPanel; [Windows.Controls.Grid]::SetColumn($txt, 1)
  $t = New-Object Windows.Controls.TextBlock; $t.Text = $s.T; $t.FontSize = 16.5; $t.FontWeight = "SemiBold"; $t.Foreground = "#5E6E86"
  $st = New-Object Windows.Controls.TextBlock; $st.Text = $s.S; $st.FontSize = 12.5; $st.Foreground = "#4F5F77"; $st.Margin = "0,2,0,0"
  $txt.Children.Add($t) | Out-Null; $txt.Children.Add($st) | Out-Null
  $g.Children.Add($icon) | Out-Null; $g.Children.Add($txt) | Out-Null
  (E "Steps").Children.Add($g) | Out-Null
  $rows += @{ Row = $g; Ring = $ring; Arc = $arc; Rot = $rot; Ok = $ok; OkS = $okS; T = $t; S = $st; State = "wait" }
}
function EtatEtape($i, $state) {
  $r = $rows[$i]; if ($r.State -eq $state) { return }; $r.State = $state
  switch ($state) {
    "run" {
      $r.T.Foreground = "#F3F6FB"; $r.S.Foreground = "#9AA8BD"; $r.Ring.Stroke = "#1E3A5A"; $r.Arc.Visibility = "Visible"
      $spin = Anim 0 360 900 $false; $spin.RepeatBehavior = [Windows.Media.Animation.RepeatBehavior]::Forever
      $r.Rot.BeginAnimation([Windows.Media.RotateTransform]::AngleProperty, $spin)
    }
    { $_ -in "ok", "warn" } {
      $r.Arc.Visibility = "Collapsed"; $r.Rot.BeginAnimation([Windows.Media.RotateTransform]::AngleProperty, $null)
      $r.Ok.Visibility = "Visible"; if ($state -eq "warn") { $r.Ok.Background = "#F59E0B"; $r.Ok.Child.Text = "!" }
      $r.T.Foreground = "#DCE4F0"; $r.S.Foreground = "#7F8DA3"
      $b = New-Object Windows.Media.Animation.BackEase; $b.Amplitude = 0.6; $b.EasingMode = "EaseOut"
      $sc = Anim 0.2 1 420; $sc.EasingFunction = $b
      $r.OkS.BeginAnimation([Windows.Media.ScaleTransform]::ScaleXProperty, $sc); $r.OkS.BeginAnimation([Windows.Media.ScaleTransform]::ScaleYProperty, $sc)
    }
  }
}
$barMax = 0
function Avancer($pct) {
  $pct = [Math]::Max(0, [Math]::Min(100, $pct))
  $w = ((E "Track").ActualWidth) * $pct / 100
  (E "Bar").BeginAnimation([Windows.FrameworkElement]::WidthProperty, (Anim $null $w 450))
  (E "Pct").Text = ("{0:0} %" -f $pct)
}

# ───────── Travail d'installation (dans un fil séparé pour garder la fenêtre fluide)
$sync = [hashtable]::Synchronized(@{ Step = -1; States = @("wait", "wait", "wait", "wait", "wait"); Sub = 0.0; Detail = ""; Finished = $false; Fatal = $false; Warnings = New-Object System.Collections.ArrayList })
$travail = {
  param($sync, $Kit, $Racine, $Apercu, $log, $Cache, $Modele)
  $ErrorActionPreference = "Stop"
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

  # Fichiers officiels et sommes SHA-256 publiées par les éditeurs (les mêmes que outils/construire_kit_complet.py).
  $LOGICIELS = @{
    ollama = @{ Nom = "Ollama"; Fichier = "ollama-windows-amd64.zip"; Url = "https://github.com/ollama/ollama/releases/download/v0.40.16/ollama-windows-amd64.zip"; Sha256 = "50fcf5ad54277f2fa5d173ebfc93bcb017adbc0c9ef2314daabc96ca9e6aa64e"; Taille = 1618244995 }
    node   = @{ Nom = "Node.js"; Fichier = "node-v26.13.1-win-x64.zip"; Url = "https://nodejs.org/dist/v26.13.1/node-v26.13.1-win-x64.zip"; Sha256 = "e2edda75bfb089654705cf65a13b58933bfd5f57148e8ebda916f58a2474f1f7"; Taille = 41166246 }
    python = @{ Nom = "Python"; Fichier = "python-3.14.10-embed-amd64.zip"; Url = "https://www.python.org/ftp/python/3.14.10/python-3.14.10-embed-amd64.zip"; Sha256 = "90905e64a840557d8c1bc4f5b74db3d7ee85e3ffb217611cac1c7813acea4159"; Taille = 12619664 }
  }
  $Outils = Join-Path $Kit "outils-integres"
  $Telech = Join-Path $Outils "telechargements"
  $script:Base = 0.0; $script:Poids = 1.0

  function Journal($t) { Add-Content -Path $log -Value ("[{0:HH:mm:ss}] {1}" -f (Get-Date), $t) -Encoding UTF8 }
  function Etape($i) { if ($sync.Step -ge 0 -and $sync.States[$sync.Step] -eq "run") { $sync.States[$sync.Step] = "ok" }; $sync.Step = $i; $sync.Sub = 0; $sync.States[$i] = "run"; Journal "== Étape $($i+1)" }
  function Alerte($i, $t) { $sync.States[$i] = "warn"; [void]$sync.Warnings.Add($t); Journal "ATTENTION : $t" }
  function Hash($chemin) { $s = [IO.File]::OpenRead($chemin); try { $a = [Security.Cryptography.SHA256]::Create(); -join ($a.ComputeHash($s) | ForEach-Object { $_.ToString("x2") }) } finally { $s.Dispose() } }
  function Volume([double]$o) { if ($o -ge 1GB) { "{0:N1} Go" -f ($o / 1GB) } else { "{0:N0} Mo" -f ($o / 1MB) } }
  function Avance([double]$f) { $sync.Sub = $script:Base + $script:Poids * [Math]::Max(0, [Math]::Min(1, $f)) }

  # Téléchargement contrôlé par SHA-256, avec reprise (fichier .part conservé si la connexion coupe)
  function Telecharger($l) {
    if ($Cache) {
      $c = Join-Path $Cache $l.Fichier
      if ((Test-Path -LiteralPath $c) -and (Hash $c) -eq $l.Sha256) { Journal "$($l.Nom) : fichier pris dans $Cache (somme SHA-256 conforme)"; Avance 1; return $c }
    }
    New-Item -ItemType Directory -Force -Path $Telech | Out-Null
    $cible = Join-Path $Telech $l.Fichier
    if ((Test-Path -LiteralPath $cible) -and (Hash $cible) -eq $l.Sha256) { Avance 1; return $cible }
    $part = "$cible.part"
    for ($essai = 1; $essai -le 4; $essai++) {
      try {
        $deja = if (Test-Path -LiteralPath $part) { (Get-Item -LiteralPath $part).Length } else { [long]0 }
        if ($deja -ge $l.Taille) { break }
        $req = [Net.HttpWebRequest]::Create($l.Url)
        $req.Proxy = [Net.WebRequest]::GetSystemWebProxy(); $req.Proxy.Credentials = [Net.CredentialCache]::DefaultNetworkCredentials
        $req.UserAgent = "kit-campus-iales-installation"; $req.Timeout = 60000; $req.ReadWriteTimeout = 120000
        if ($deja -gt 0) { $req.AddRange([long]$deja) }
        $rep = $req.GetResponse()
        if ($deja -gt 0 -and [int]$rep.StatusCode -ne 206) { $deja = [long]0 }
        $flux = $rep.GetResponseStream()
        $sortie = if ($deja -gt 0) { New-Object IO.FileStream($part, [IO.FileMode]::Append) } else { [IO.File]::Create($part) }
        if ($deja -gt 0) { Journal "$($l.Nom) : reprise du téléchargement à $(Volume $deja)" }
        try {
          $tampon = New-Object byte[] (1MB); $dernier = [DateTime]::MinValue
          while (($n = $flux.Read($tampon, 0, $tampon.Length)) -gt 0) {
            $sortie.Write($tampon, 0, $n); $deja += $n
            if (((Get-Date) - $dernier).TotalMilliseconds -gt 400) {
              Avance ($deja / $l.Taille); $sync.Detail = "Téléchargement de $($l.Nom) : $(Volume $deja) sur $(Volume $l.Taille)"; $dernier = Get-Date
            }
          }
        } finally { $sortie.Close(); $flux.Close(); $rep.Close() }
        break
      } catch {
        Journal "$($l.Nom) : essai $essai interrompu ($($_.Exception.Message))"
        if ($essai -eq 4) { throw "téléchargement de $($l.Nom) impossible ($($_.Exception.Message)). Vérifiez la connexion à Internet, puis relancez l'installateur : il reprendra où il s'est arrêté." }
        $sync.Detail = "Connexion interrompue : nouvel essai dans $(5 * $essai) s…"; Start-Sleep -Seconds (5 * $essai)
      }
    }
    $sync.Detail = "Contrôle de $($l.Nom) (somme SHA-256)…"
    if ((Hash $part) -ne $l.Sha256) { Remove-Item -LiteralPath $part -Force; throw "le fichier $($l.Fichier) téléchargé n'est pas celui attendu (somme SHA-256 différente) : il a été supprimé. Relancez l'installateur." }
    Move-Item -LiteralPath $part -Destination $cible -Force
    Journal "$($l.Nom) : téléchargé et contrôlé ($(Volume $l.Taille))"
    return $cible
  }

  # Extraction avec avancement ; $garder filtre les fichiers, $prefixe est retiré des chemins
  function Extraire($zip, $dest, $nom, [scriptblock]$garder = $null, [string]$prefixe = "") {
    $z = [IO.Compression.ZipFile]::OpenRead($zip)
    try {
      $entrees = @($z.Entries | Where-Object { $_.Name })
      $racineDest = [IO.Path]::GetFullPath($dest).TrimEnd('\') + '\'
      for ($i = 0; $i -lt $entrees.Count; $i++) {
        $rel = $entrees[$i].FullName
        if ($prefixe -and $rel.StartsWith($prefixe)) { $rel = $rel.Substring($prefixe.Length) }
        if (-not $rel -or ($garder -and -not (& $garder $rel))) { continue }
        $d = [IO.Path]::GetFullPath((Join-Path $dest $rel))
        if (-not $d.StartsWith($racineDest, [StringComparison]::OrdinalIgnoreCase)) { throw "chemin suspect dans $([IO.Path]::GetFileName($zip)) : $($entrees[$i].FullName)" }
        New-Item -ItemType Directory -Force -Path (Split-Path $d) | Out-Null
        [IO.Compression.ZipFileExtensions]::ExtractToFile($entrees[$i], $d, $true)
        if ($i % 20 -eq 0) { Avance (($i + 1) / $entrees.Count); $sync.Detail = "Installation de $nom : fichier $($i + 1) sur $($entrees.Count)" }
      }
    } finally { $z.Dispose() }
    Avance 1
  }

  function Version-Kit($dossier) { try { [Version]((Get-Content -LiteralPath (Join-Path $dossier "VERSION") -Raw).Trim()) } catch { [Version]"0.0" } }
  function Arreter-Dossier($dossier) {
    $d = [IO.Path]::GetFullPath($dossier).TrimEnd('\') + '\'
    Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($d, [StringComparison]::OrdinalIgnoreCase) } |
      ForEach-Object { Journal "Arrêt de $($_.Name) (pid $($_.ProcessId))"; Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  }
  function Url-Ok($u) { try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 $u | Out-Null; $true } catch { $false } }

  try {
    Journal "Installation du kit dans $Kit (modèle d'IA : $Modele)"
    if ($Apercu) {
      $txt = @("Kit 3.16.2 : application en place", "Téléchargement d'Ollama : 1,2 Go sur 1,6 Go", "Téléchargement du modèle : 4,1 Go sur 6,0 Go", "Téléchargement de ggml-large-v3-turbo-q5_0.bin…", "Icône créée sur le Bureau")
      for ($i = 0; $i -lt 5; $i++) { Etape $i; for ($k = 1; $k -le 20; $k++) { $sync.Sub = $k / 20; $sync.Detail = "$($txt[$i])  ($([int]($k*5)) %)"; Start-Sleep -Milliseconds ($(if ($i -eq 2) { 160 } else { 70 })) } }
      $sync.States[4] = "ok"; return
    }

    # 1. Application : reprise d'une version précédente installée au même endroit, espace disque
    Etape 0
    if (-not (Test-Path -LiteralPath (Join-Path $Kit "demarrer.bat"))) { throw "l'application n'a pas été copiée dans $Kit : relancez l'installateur." }
    $anciens = @(Get-ChildItem -LiteralPath $Racine -Directory -Filter "kit-campus-iales-v*" | Where-Object { $_.FullName -ne $Kit } | Sort-Object { Version-Kit $_.FullName } -Descending)
    $source = $anciens | Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName "outils-integres\ollama\ollama.exe") } | Select-Object -First 1
    if ($source -and -not (Test-Path -LiteralPath $Outils)) {
      $sync.Detail = "Reprise de l'IA déjà installée ($($source.Name))…"
      Arreter-Dossier $source.FullName; Start-Sleep -Seconds 1
      Move-Item -LiteralPath (Join-Path $source.FullName "outils-integres") -Destination $Outils
      Journal "IA intégrée reprise de $($source.Name)"
    }
    $donnees = Join-Path $Kit "donnees"
    $vide = -not (Get-ChildItem -LiteralPath $donnees -Force -ErrorAction SilentlyContinue | Where-Object { $_.Name -ne "A_PROPOS.txt" })
    $avecDonnees = $anciens | Where-Object { Get-ChildItem -LiteralPath (Join-Path $_.FullName "donnees") -Force -ErrorAction SilentlyContinue | Where-Object { $_.Name -ne "A_PROPOS.txt" } } | Select-Object -First 1
    if ($vide -and $avecDonnees) {
      $sync.Detail = "Copie de vos données ($($avecDonnees.Name))…"
      Copy-Item -Path (Join-Path $avecDonnees.FullName "donnees\*") -Destination $donnees -Recurse -Force
      Journal "Données copiées depuis $($avecDonnees.Name) (l'original est conservé)"
    }
    if ($sync.Profil) {
      # Coordonnées du commissaire enquêteur saisies dans l'installateur (prioritaires sur celles d'une version précédente).
      New-Item -ItemType Directory -Force -Path $donnees | Out-Null
      [IO.File]::WriteAllText((Join-Path $donnees "profil-ce.json"), $sync.Profil, (New-Object Text.UTF8Encoding($false)))
      Journal "Coordonnées du commissaire enquêteur enregistrées (donnees\profil-ce.json)"
    }
    $sync.Sub = 0.6
    $besoin = [long]0
    if (-not (Test-Path -LiteralPath (Join-Path $Outils "ollama\ollama.exe"))) { $besoin += 4.2GB }
    $besoin += $(if ($Modele -eq "ministral-3:8b") { 6.5GB } else { 3.5GB })
    if (-not (Test-Path -LiteralPath (Join-Path $Outils "whisper\bin\whisper-server.exe"))) { $besoin += 1.3GB }
    $libre = (New-Object IO.DriveInfo ([IO.Path]::GetPathRoot($Kit))).AvailableFreeSpace
    Journal ("Espace libre : {0:N1} Go, nécessaire au plus : {1:N1} Go" -f ($libre / 1GB), ($besoin / 1GB))
    if ($libre -lt $besoin) { throw ("espace disque insuffisant sur {0} : il faut environ {1:N0} Go libres (il en reste {2:N1}). Libérez de la place, puis relancez l'installateur." -f [IO.Path]::GetPathRoot($Kit), [Math]::Ceiling($besoin / 1GB), ($libre / 1GB)) }
    $sync.Sub = 1

    # 2. IA locale : Ollama, Node.js et Python portables
    Etape 1
    $licences = Join-Path $Outils "LICENCES"
    New-Item -ItemType Directory -Force -Path $licences | Out-Null
    if (-not (Test-Path -LiteralPath (Join-Path $Outils "ollama\ollama.exe"))) {
      $script:Base = 0; $script:Poids = 0.62; $zip = Telecharger $LOGICIELS.ollama
      $script:Base = 0.62; $script:Poids = 0.25
      $tmp = Join-Path $Outils "ollama.prepa"; if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Recurse -Force }
      Extraire $zip $tmp "Ollama"
      Move-Item -LiteralPath $tmp -Destination (Join-Path $Outils "ollama")
    } else { Journal "Ollama déjà présent" }
    if (-not (Test-Path -LiteralPath (Join-Path $Outils "node\node.exe"))) {
      $script:Base = 0.87; $script:Poids = 0.06; $zip = Telecharger $LOGICIELS.node
      $script:Base = 0.93; $script:Poids = 0.01
      Extraire $zip (Join-Path $Outils "node") "Node.js" { param($n) $n -in "node.exe", "LICENSE", "README.md" } "node-v26.13.1-win-x64/"
      Copy-Item -LiteralPath (Join-Path $Outils "node\LICENSE") -Destination (Join-Path $licences "node-LICENSE.txt") -Force
    }
    if (-not (Test-Path -LiteralPath (Join-Path $Outils "python\python.exe"))) {
      $script:Base = 0.94; $script:Poids = 0.04; $zip = Telecharger $LOGICIELS.python
      $script:Base = 0.98; $script:Poids = 0.02
      Extraire $zip (Join-Path $Outils "python") "Python"
      if (Test-Path -LiteralPath (Join-Path $Outils "python\LICENSE.txt")) { Copy-Item -LiteralPath (Join-Path $Outils "python\LICENSE.txt") -Destination (Join-Path $licences "python-LICENSE.txt") -Force }
    }
    Set-Content -LiteralPath (Join-Path $licences "A_LIRE.txt") -Encoding UTF8 -Value @(
      "Licences des composants installés avec le kit Campus IAlès",
      "", "- Ollama 0.40.16 (Windows x64, portable) : MIT — https://github.com/ollama/ollama/blob/main/LICENSE",
      "- Node.js 26.13.1 (Windows x64, portable) : MIT et licences tierces — fichier node-LICENSE.txt",
      "- Python 3.14.10 (distribution embarquable) : PSF License — fichier python-LICENSE.txt",
      "- Modèle d'IA $Modele (Mistral AI) : licence publiée avec le modèle (registre Ollama).",
      "- Transcription : whisper.cpp (MIT) et son modèle large-v3-turbo (OpenAI, MIT).",
      "- Photo du bandeau : « Panoramic view of Ales 02 », Krzysztof Golik, CC BY-SA 4.0, Wikimedia Commons.")
    Set-Content -LiteralPath (Join-Path $Outils "LISEZMOI.txt") -Encoding UTF8 -Value @(
      "Outils intégrés au kit (ne pas modifier), installés par l'installateur du Campus IAlès :",
      "- ollama/  : Ollama 0.40.16 (Windows x64, portable, avec bibliothèques CUDA pour cartes NVIDIA)",
      "- modeles/ : $Modele (format Ollama) ; d'autres modèles s'ajoutent depuis l'onglet Installation du kit",
      "- node/    : Node.js 26.13.1 LTS (Windows x64, portable) — démarrage de secours",
      "- python/  : Python 3.14.10 (distribution « embarquable » Windows x64) — démarrage de secours",
      "- whisper/ : transcription des réunions (whisper.cpp et son modèle)",
      "Ces programmes ne s'installent pas dans Windows : ils sont lancés par demarrer.bat et arrêtés par arreter.bat.")
    if (Test-Path -LiteralPath $Telech) { Remove-Item -LiteralPath $Telech -Recurse -Force -ErrorAction SilentlyContinue }
    $sync.Sub = 1

    # 3. Modèle d'IA : Ollama du kit démarré sur un port libre, le temps du téléchargement
    Etape 2
    $script:Base = 0; $script:Poids = 1
    $exe = Join-Path $Outils "ollama\ollama.exe"
    $port = 11436; while ($port -lt 11460 -and (Url-Ok "http://127.0.0.1:$port/api/version")) { $port++ }
    $psi = New-Object Diagnostics.ProcessStartInfo; $psi.FileName = $exe; $psi.Arguments = "serve"; $psi.WorkingDirectory = Split-Path $exe
    $psi.UseShellExecute = $false; $psi.CreateNoWindow = $true; $psi.RedirectStandardOutput = $true; $psi.RedirectStandardError = $true
    $psi.EnvironmentVariables["OLLAMA_HOST"] = "127.0.0.1:$port"; $psi.EnvironmentVariables["OLLAMA_MODELS"] = (Join-Path $Outils "modeles")
    $psi.EnvironmentVariables["OLLAMA_NOPRUNE"] = "1"; $psi.EnvironmentVariables["OLLAMA_NOHISTORY"] = "1"
    $ollama = [Diagnostics.Process]::Start($psi)
    try {
      $sync.Detail = "Démarrage de l'IA locale…"
      for ($k = 0; $k -lt 60 -and -not (Url-Ok "http://127.0.0.1:$port/api/version"); $k++) { Start-Sleep -Milliseconds 500 }
      if (-not (Url-Ok "http://127.0.0.1:$port/api/version")) { throw "l'IA locale (Ollama) ne démarre pas sur ce poste" }
      $tags = try { (Invoke-WebRequest -UseBasicParsing -TimeoutSec 5 "http://127.0.0.1:$port/api/tags").Content } catch { "" }
      if ($tags -match ('"' + [Regex]::Escape($Modele) + '"')) { $sync.Detail = "Modèle $Modele déjà présent"; Journal "Modèle $Modele déjà présent" }
      else {
        $okPull = $false; $couches = @{}
        for ($essai = 1; $essai -le 3 -and -not $okPull; $essai++) {
          try {
            $req = [Net.HttpWebRequest]::Create("http://127.0.0.1:$port/api/pull"); $req.Method = "POST"; $req.ContentType = "application/json"; $req.Timeout = 30000; $req.ReadWriteTimeout = 600000
            $body = [Text.Encoding]::UTF8.GetBytes('{"model":"' + $Modele + '","stream":true}'); $s = $req.GetRequestStream(); $s.Write($body, 0, $body.Length); $s.Close()
            $rd = New-Object IO.StreamReader($req.GetResponse().GetResponseStream())
            try {
              while ($null -ne ($l = $rd.ReadLine())) {
                try { $j = $l | ConvertFrom-Json } catch { continue }
                if ($j.error) { throw $j.error }
                if ($j.digest -and $j.total) {
                  $couches[$j.digest] = @([double]$(if ($j.completed) { $j.completed } else { 0 }), [double]$j.total)
                  $fait = 0.0; $tout = 0.0; foreach ($c in $couches.Values) { $fait += $c[0]; $tout += $c[1] }
                  if ($tout -gt 100MB) { Avance ($fait / $tout); $sync.Detail = "Téléchargement du modèle $Modele : $(Volume $fait) sur $(Volume $tout)" }
                } elseif ($j.status) {
                  $sync.Detail = @{ "pulling manifest" = "Préparation du téléchargement…"; "verifying sha256 digest" = "Contrôle de l'intégrité du modèle…"; "writing manifest" = "Enregistrement du modèle…"; "success" = "Modèle installé et vérifié" }[$j.status]
                  if (-not $sync.Detail) { $sync.Detail = $j.status }
                }
                if ($j.status -eq "success") { $okPull = $true }
              }
            } finally { $rd.Close() }
          } catch {
            Journal "Modèle : essai $essai interrompu ($($_.Exception.Message))"
            if ($essai -lt 3) { $sync.Detail = "Connexion interrompue : nouvel essai…"; Start-Sleep -Seconds (5 * $essai) }
          }
        }
        if ($okPull) { Journal "Modèle $Modele installé" } else { Alerte 2 "Le modèle d'IA $Modele n'a pas pu être téléchargé : relancez l'installateur plus tard, ou installez-le depuis l'onglet Installation du kit." }
      }
    } finally {
      # Arrêt de l'Ollama lancé ici (et de lui seul) : le kit démarrera le sien à l'ouverture.
      Get-CimInstance Win32_Process -Filter "ParentProcessId=$($ollama.Id)" | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
      if (-not $ollama.HasExited) { $ollama.Kill() }
    }
    if ($sync.States[2] -eq "run") { $sync.Sub = 1 }

    # 4. Transcription : script du kit (téléchargements contrôlés, état dans donnees\transcription-installation.json)
    Etape 3
    $script:Base = 0; $script:Poids = 1
    if (Test-Path -LiteralPath (Join-Path $Outils "whisper\bin\whisper-server.exe")) { Journal "Transcription déjà installée"; $sync.Sub = 1 }
    else {
      $etatT = Join-Path $donnees "transcription-installation.json"
      if (Test-Path -LiteralPath $etatT) { Remove-Item -LiteralPath $etatT -Force }
      $scriptT = Join-Path $Kit "application\kit\installer-transcription.ps1"
      $p = Start-Process powershell.exe -ArgumentList @("-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", "`"$scriptT`"") -WindowStyle Hidden -PassThru
      $etatLu = $null
      while (-not $p.HasExited) {
        Start-Sleep -Milliseconds 600
        try { $etatLu = Get-Content -LiteralPath $etatT -Raw -Encoding UTF8 | ConvertFrom-Json } catch { }
        if ($etatLu) {
          if ($etatLu.total -gt 0) { Avance ([double]$etatLu.fait / [double]$etatLu.total) }
          $sync.Detail = if ($etatLu.etat -eq "telechargement") { "Téléchargement de la transcription : $(Volume $etatLu.fait) sur $(Volume $etatLu.total)" } else { $etatLu.message }
        }
      }
      try { $etatLu = Get-Content -LiteralPath $etatT -Raw -Encoding UTF8 | ConvertFrom-Json } catch { }
      if ($p.ExitCode -eq 0 -or ($etatLu -and $etatLu.etat -eq "termine")) { Journal "Transcription installée"; $sync.Sub = 1 }
      else { Alerte 3 ("Transcription non installée : " + $(if ($etatLu) { $etatLu.message } else { "code $($p.ExitCode)" }) + " Vous pourrez l'installer depuis l'onglet « Réunions publiques ».") }
      # Le script démarre la transcription : on l'arrête, le kit la relancera à son ouverture.
      Get-CimInstance Win32_Process -Filter "Name='whisper-server.exe'" | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($Outils, [StringComparison]::OrdinalIgnoreCase) } |
        ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    }

    # 5. Icône du Bureau (script du kit : elle suivra les mises à jour)
    Etape 4
    [Console]::OutputEncoding = [Text.Encoding]::UTF8  # réponse JSON du script en UTF-8
    $sortie = & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Kit "application\kit\raccourci-bureau.ps1") -Kit $Kit
    $res = try { ($sortie | Select-Object -Last 1) | ConvertFrom-Json } catch { $null }
    if ($res -and $res.ok) { Journal "Icône du Bureau : $($res.message) ($($res.chemin))"; $sync.Sub = 1 }
    else { Alerte 4 ("Icône du Bureau non créée" + $(if ($res) { " : $($res.message)" } else { "" }) + ". Ouvrez le kit par demarrer.bat, puis Mise à jour › Réglages.") }
    if ($sync.States[4] -eq "run") { $sync.States[4] = "ok" }
  } catch {
    $sync.Fatal = $true
    if ($sync.Step -ge 0) { $sync.States[$sync.Step] = "warn" }
    [void]$sync.Warnings.Add("Installation interrompue : $($_.Exception.Message)")
    Journal "ERREUR : $($_.Exception.Message)"
  } finally { Journal "Fin de l'installation"; $sync.Finished = $true }
}

function Terminer {
  $etat.Phase = "done"; Montrer "Done"
  $warn = $sync.Warnings.Count
  if ($warn) {
    (E "DoneTitle").Text = if ($sync.Fatal) { "Installation à reprendre" } else { "Installation terminée, avec $warn point$(if($warn -gt 1){'s'}) à vérifier" }
    (E "BadgeCircle").Stroke = "#F59E0B"; (E "BadgeCircle").Fill = "#12F59E0B"; (E "BadgeMark").Stroke = "#F59E0B"; (E "BtnLog").Visibility = "Visible"
    (E "DoneSub").Text = ($sync.Warnings -join "`n")
    if ($sync.Fatal) { (E "BtnLaunch").Visibility = "Collapsed" }
  } else { (E "DoneSub").Text = "Le kit est installé sur ce poste, avec son IA locale ($Modele) et la transcription des réunions. L'icône Observ’IA vous attend sur le Bureau." }
  $tips = if ($sync.Fatal) { @("Relancez l'installateur : il reprendra où il s'est arrêté, sans tout retélécharger.") } else {
    @("Pour ouvrir le kit, double-cliquez sur l'icône « Observ’IA » du Bureau.",
      "Les mises à jour se font ensuite depuis l'application, onglet « Mise à jour ».",
      "Pour débuter, ouvrez l'onglet « Guide d'usage » : il explique chaque étape de l'enquête.") }
  $d = 500
  foreach ($t in $tips) {
    $tb = New-Object Windows.Controls.TextBlock; $tb.Text = "•  $t"; $tb.Foreground = "#C9D4E5"; $tb.FontSize = 14; $tb.Margin = "0,0,0,8"; $tb.TextWrapping = "Wrap"
    (E "Tips").Children.Add($tb) | Out-Null; Entree $tb $d 12; $d += 140
  }
  $b = New-Object Windows.Media.Animation.BackEase; $b.Amplitude = 0.5; $b.EasingMode = "EaseOut"
  $sc = Anim 0 1 600; $sc.EasingFunction = $b
  (E "BadgeScale").BeginAnimation([Windows.Media.ScaleTransform]::ScaleXProperty, $sc); (E "BadgeScale").BeginAnimation([Windows.Media.ScaleTransform]::ScaleYProperty, $sc)
  if ($Auto -and -not $CaptureDir) { $script:fin = New-Object Windows.Threading.DispatcherTimer; $script:fin.Interval = [TimeSpan]::FromSeconds(3); $script:fin.Add_Tick({ $script:fin.Stop(); $win.Close() }); $script:fin.Start() }
  $dash = Anim 60 0 520; $dash.BeginTime = [TimeSpan]::FromMilliseconds(350)
  (E "BadgeMark").BeginAnimation([Windows.Shapes.Shape]::StrokeDashOffsetProperty, $dash)
}

$timer = New-Object Windows.Threading.DispatcherTimer; $timer.Interval = [TimeSpan]::FromMilliseconds(180)
$timer.Add_Tick({
  for ($i = 0; $i -lt 5; $i++) { EtatEtape $i $sync.States[$i] }
  $tot = 0; for ($i = 0; $i -lt 5; $i++) { $w = $steps[$i].W; if ($sync.States[$i] -in "ok", "warn") { $tot += $w } elseif ($i -eq $sync.Step) { $tot += $w * [Math]::Min(1, $sync.Sub) } }
  if ([Math]::Abs($tot - $script:barMax) -ge 0.5) { $script:barMax = $tot; Avancer $tot }
  if ($sync.Step -ge 0) { (E "ProgTitle").Text = $steps[$sync.Step].T }
  (E "Detail").Text = $sync.Detail
  if ($sync.Finished -and $etat.Phase -eq "run") { $timer.Stop(); for ($i = 0; $i -lt 5; $i++) { EtatEtape $i $sync.States[$i] }; if (-not $sync.Fatal) { Avancer 100 }; $win.Dispatcher.BeginInvoke([Action]{ Start-Sleep -Milliseconds 700; Terminer }) | Out-Null }
})

function Demarrer {
  $etat.Phase = "run"; Montrer "Progress"
  $i = 0; foreach ($r in $rows) { Entree $r.Row (120 + 90 * $i) 14; $i++ }
  $rs = [RunspaceFactory]::CreateRunspace(); $rs.ApartmentState = "MTA"; $rs.Open()
  $script:ps = [PowerShell]::Create(); $script:ps.Runspace = $rs
  [void]$script:ps.AddScript($travail).AddArgument($sync).AddArgument($Kit).AddArgument($Racine).AddArgument([bool]$Apercu).AddArgument($log).AddArgument($Cache).AddArgument($Modele)
  [void]$script:ps.BeginInvoke(); $timer.Start()
}

# Coordonnées : pré-remplies avec celles d'une installation précédente
function Profil-Precedent {
  foreach ($d in @(Get-ChildItem -LiteralPath $Racine -Directory -Filter "kit-campus-iales-v*" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending)) {
    $f = Join-Path $d.FullName "donnees\profil-ce.json"
    if (Test-Path -LiteralPath $f) { try { return (Get-Content -LiteralPath $f -Raw -Encoding UTF8 | ConvertFrom-Json) } catch { } }
  }
  return $null
}
(E "BtnInstall").Add_Click({
  $p = Profil-Precedent
  if ($p) {
    (E "PNom").Text = [string]$p.commissaire; (E "PQualite").Text = [string]$p.qualite; (E "PAdresse").Text = [string]$p.adresse
    (E "PTelephone").Text = [string]$p.telephone; (E "PCourriel").Text = [string]$p.courriel
    (E "PCouverture").IsChecked = [bool]$p.coordonneesCouverture
    (E "PMadame").IsChecked = ([string]$p.civilite -eq "Madame"); (E "PMonsieur").IsChecked = ([string]$p.civilite -eq "Monsieur")
  }
  $etat.Phase = "profil"; Montrer "Profil"; (E "PNom").Focus() | Out-Null
})
(E "BtnRetour").Add_Click({ $etat.Phase = "welcome"; Montrer "Welcome" })
(E "BtnLancer").Add_Click({
  $nom = (E "PNom").Text.Trim()
  if (-not $nom) { [Windows.MessageBox]::Show($win, "Indiquez votre prénom et votre nom : ils figurent sur la page de garde et en pied de page des procès-verbaux.", "Observ’IA", "OK", "Information") | Out-Null; (E "PNom").Focus() | Out-Null; return }
  $civ = if ((E "PMadame").IsChecked) { "Madame" } elseif ((E "PMonsieur").IsChecked) { "Monsieur" } else { "" }
  $sync.Profil = ConvertTo-Json -Compress -InputObject ([ordered]@{
    civilite = $civ; commissaire = $nom; qualite = (E "PQualite").Text.Trim(); adresse = (E "PAdresse").Text.Trim()
    telephone = (E "PTelephone").Text.Trim(); courriel = (E "PCourriel").Text.Trim(); coordonneesCouverture = [bool](E "PCouverture").IsChecked
    saisiLe = (Get-Date -Format "yyyy-MM-dd")
  })
  Demarrer
})
(E "BtnCancel").Add_Click({
  if ([Windows.MessageBox]::Show($win, "Annuler l'installation du kit ?", "Observ’IA", "YesNo", "Question") -eq "Yes") {
    $un = Join-Path $Racine "unins000.exe"; if (-not $Apercu -and (Test-Path $un)) { Start-Process $un -ArgumentList "/VERYSILENT", "/SUPPRESSMSGBOXES" }
    $win.Close()
  } })
(E "BtnClose").Add_Click({
  if ($etat.Phase -eq "run") { if ([Windows.MessageBox]::Show($win, "L'installation est en cours. La fermer quand même ? Relancez ensuite l'installateur : il reprendra où il s'est arrêté.", "Observ’IA", "YesNo", "Warning") -ne "Yes") { return } }
  elseif ($etat.Phase -eq "welcome" -or $etat.Phase -eq "profil") { (E "BtnCancel").RaiseEvent((New-Object Windows.RoutedEventArgs ([Windows.Controls.Button]::ClickEvent))); return }
  $win.Close() })
(E "BtnFinish").Add_Click({ $win.Close() })
(E "BtnLog").Add_Click({ if (Test-Path $log) { Start-Process notepad.exe $log } })
(E "BtnLaunch").Add_Click({
  if (-not $Apercu) { Start-Process -FilePath (Join-Path $Kit "demarrer.bat") -WorkingDirectory $Kit }
  $win.Close() })

function Capture($nom) {
  $win.UpdateLayout(); $rtb = New-Object Windows.Media.Imaging.RenderTargetBitmap ([int]$win.ActualWidth), ([int]$win.ActualHeight), 96, 96, ([Windows.Media.PixelFormats]::Pbgra32)
  $rtb.Render($win); $enc = New-Object Windows.Media.Imaging.PngBitmapEncoder; $enc.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($rtb))
  $f = [IO.File]::Create((Join-Path $CaptureDir "$nom.png")); $enc.Save($f); $f.Close()
}
# Entrée de l'écran d'accueil
$win.Add_ContentRendered({
  $d = 150; foreach ($n in "W1", "W2", "W3", "W4") { Entree (E $n) $d 22; $d += 140 }
  if ($Auto -and -not $CaptureDir) { Demarrer }
  if ($CaptureDir) {
    New-Item -ItemType Directory -Force $CaptureDir | Out-Null
    $script:cap = 0
    $script:ct = New-Object Windows.Threading.DispatcherTimer; $script:ct.Interval = [TimeSpan]::FromMilliseconds(1600)
    $script:ct.Add_Tick({
      $script:cap++
      switch ($script:cap) {
        1 { Capture "1-accueil"; (E "BtnInstall").RaiseEvent((New-Object Windows.RoutedEventArgs ([Windows.Controls.Button]::ClickEvent))); (E "PMonsieur").IsChecked = $true; (E "PNom").Text = "Jean Exemple"; (E "PAdresse").Text = "1 rue de l'Exemple`n11000 Ville-Exemple"; (E "PQualite").Text = "Ingénieur honoraire"; (E "PCourriel").Text = "ce@exemple.fr" }
        2 { Capture "1b-coordonnees"; (E "BtnLancer").RaiseEvent((New-Object Windows.RoutedEventArgs ([Windows.Controls.Button]::ClickEvent))) }
        4 { Capture "2-progression" }
        { $_ -gt 4 -and $etat.Phase -eq "done" } { $script:ct.Stop(); $script:t2 = New-Object Windows.Threading.DispatcherTimer; $script:t2.Interval = [TimeSpan]::FromMilliseconds(1800); $script:t2.Add_Tick({ $script:t2.Stop(); Capture "3-termine"; $win.Close() }); $script:t2.Start() }
      }
    }); $script:ct.Start()
  }
})
[void]$win.ShowDialog()
if ($script:ps) { $script:ps.Dispose() }
