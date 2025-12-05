import { useEffect, useState } from 'react';
import { LivingAppsService, extractRecordId } from '@/services/livingAppsService';
import type { Workouts, Ernaehrung, Koerperdaten, Ziele, WorkoutLogs, Uebungen } from '@/types/app';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  TrendingUp,
  TrendingDown,
  Activity,
  Utensils,
  Weight,
  Target,
  Calendar,
  Plus,
  AlertCircle,
  Dumbbell,
  Flame,
  Zap
} from 'lucide-react';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, PieChart, Pie, Cell } from 'recharts';
import { format, subDays, startOfWeek, endOfWeek, isWithinInterval } from 'date-fns';
import { de } from 'date-fns/locale';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";

// Farbpalette für Charts
const COLORS = ['#8884d8', '#82ca9d', '#ffc658', '#ff8042', '#8dd1e1', '#d084d0'];

interface DashboardData {
  workouts: Workouts[];
  ernaehrung: Ernaehrung[];
  koerperdaten: Koerperdaten[];
  ziele: Ziele[];
  workoutLogs: WorkoutLogs[];
  uebungen: Uebungen[];
}

export default function Dashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [workoutForm, setWorkoutForm] = useState({
    datum: format(new Date(), 'yyyy-MM-dd'),
    typ: 'push' as const,
    dauer_minuten: 60,
    stimmung: 'gut' as const,
    rest_day: false
  });
  const { toast } = useToast();

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    try {
      setLoading(true);
      const [workouts, ernaehrung, koerperdaten, ziele, workoutLogs, uebungen] = await Promise.all([
        LivingAppsService.getWorkouts(),
        LivingAppsService.getErnaehrung(),
        LivingAppsService.getKoerperdaten(),
        LivingAppsService.getZiele(),
        LivingAppsService.getWorkoutLogs(),
        LivingAppsService.getUebungen(),
      ]);

      setData({ workouts, ernaehrung, koerperdaten, ziele, workoutLogs, uebungen });
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fehler beim Laden der Daten');
      console.error('Dashboard load error:', err);
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateWorkout() {
    try {
      await LivingAppsService.createWorkout(workoutForm);
      toast({
        title: "Workout erstellt!",
        description: "Dein neues Workout wurde erfolgreich gespeichert.",
      });
      setIsDialogOpen(false);
      loadData(); // Daten neu laden
    } catch (err) {
      toast({
        title: "Fehler",
        description: err instanceof Error ? err.message : "Workout konnte nicht erstellt werden",
        variant: "destructive",
      });
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-950 dark:to-slate-900 p-8">
        <div className="flex items-center justify-center h-96">
          <div className="text-center">
            <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-primary mx-auto mb-4"></div>
            <p className="text-muted-foreground">Lade Dashboard...</p>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-950 dark:to-slate-900 p-8">
        <Alert variant="destructive" className="max-w-2xl mx-auto mt-8">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      </div>
    );
  }

  if (!data) return null;

  // === KPI BERECHNUNGEN ===

  // Aktive Ziele
  const activeZiel = data.ziele.find(z => z.fields.status === 'aktiv');

  // Diese Woche Workouts
  const now = new Date();
  const weekStart = startOfWeek(now, { weekStartsOn: 1 });
  const weekEnd = endOfWeek(now, { weekStartsOn: 1 });
  const thisWeekWorkouts = data.workouts.filter(w => {
    if (!w.fields.datum || w.fields.rest_day) return false;
    const date = new Date(w.fields.datum);
    return isWithinInterval(date, { start: weekStart, end: weekEnd });
  });

  // Heutiger Kalorienverbrauch (Ernährung)
  const today = format(now, 'yyyy-MM-dd');
  const todayErnaehrung = data.ernaehrung.filter(e => e.fields.datum === today);
  const todayKalorien = todayErnaehrung.reduce((sum, e) => sum + (e.fields.kalorien || 0), 0);
  const todayProtein = todayErnaehrung.reduce((sum, e) => sum + (e.fields.protein || 0), 0);

  // Gewichtsentwicklung (letzte 30 Tage)
  const last30Days = data.koerperdaten
    .filter(k => k.fields.datum && k.fields.gewicht_kg)
    .sort((a, b) => new Date(b.fields.datum!).getTime() - new Date(a.fields.datum!).getTime())
    .slice(0, 30)
    .reverse();

  const currentWeight = last30Days[last30Days.length - 1]?.fields.gewicht_kg;
  const previousWeight = last30Days[0]?.fields.gewicht_kg;
  const weightChange = currentWeight && previousWeight ? currentWeight - previousWeight : 0;

  // Chart Data: Gewichtsverlauf
  const gewichtChartData = last30Days.map(k => ({
    datum: format(new Date(k.fields.datum!), 'dd.MM', { locale: de }),
    gewicht: k.fields.gewicht_kg,
  }));

  // Chart Data: Workout-Typen Verteilung (letzte 30 Tage)
  const last30DaysDate = subDays(now, 30);
  const recentWorkouts = data.workouts.filter(w =>
    w.fields.datum &&
    !w.fields.rest_day &&
    new Date(w.fields.datum) >= last30DaysDate
  );
  const workoutTypeCounts: Record<string, number> = {};
  recentWorkouts.forEach(w => {
    const typ = w.fields.typ || 'sonstiges';
    workoutTypeCounts[typ] = (workoutTypeCounts[typ] || 0) + 1;
  });
  const workoutTypeData = Object.entries(workoutTypeCounts).map(([typ, count]) => ({
    name: typ.charAt(0).toUpperCase() + typ.slice(1),
    value: count
  }));

  // Chart Data: Wöchentliche Trainingshäufigkeit (letzte 8 Wochen)
  const weeklyWorkoutData: { woche: string; anzahl: number; dauer: number }[] = [];
  for (let i = 7; i >= 0; i--) {
    const weekStartDate = startOfWeek(subDays(now, i * 7), { weekStartsOn: 1 });
    const weekEndDate = endOfWeek(subDays(now, i * 7), { weekStartsOn: 1 });
    const weekWorkouts = data.workouts.filter(w => {
      if (!w.fields.datum || w.fields.rest_day) return false;
      const date = new Date(w.fields.datum);
      return isWithinInterval(date, { start: weekStartDate, end: weekEndDate });
    });
    weeklyWorkoutData.push({
      woche: format(weekStartDate, 'dd.MM', { locale: de }),
      anzahl: weekWorkouts.length,
      dauer: weekWorkouts.reduce((sum, w) => sum + (w.fields.dauer_minuten || 0), 0)
    });
  }

  // Chart Data: Tägliche Kalorien (letzte 14 Tage)
  const kalorienChartData: { datum: string; kalorien: number; protein: number; ziel_kalorien?: number; ziel_protein?: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const date = subDays(now, i);
    const dateStr = format(date, 'yyyy-MM-dd');
    const dayErnaehrung = data.ernaehrung.filter(e => e.fields.datum === dateStr);
    kalorienChartData.push({
      datum: format(date, 'dd.MM', { locale: de }),
      kalorien: dayErnaehrung.reduce((sum, e) => sum + (e.fields.kalorien || 0), 0),
      protein: dayErnaehrung.reduce((sum, e) => sum + (e.fields.protein || 0), 0),
      ziel_kalorien: activeZiel?.fields.taeglich_kalorien,
      ziel_protein: activeZiel?.fields.taeglich_protein,
    });
  }

  // Top 3 Übungen (nach Häufigkeit)
  const uebungCounts: Record<string, { count: number; name: string }> = {};
  data.workoutLogs.forEach(log => {
    const uebungId = extractRecordId(log.fields.uebung);
    if (!uebungId) return;
    const uebung = data.uebungen.find(u => u.record_id === uebungId);
    if (uebung?.fields.name) {
      if (!uebungCounts[uebungId]) {
        uebungCounts[uebungId] = { count: 0, name: uebung.fields.name };
      }
      uebungCounts[uebungId].count++;
    }
  });
  const topUebungen = Object.values(uebungCounts)
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);

  // Durchschnittliche Workout-Stimmung
  const workoutsWithMood = data.workouts.filter(w => w.fields.stimmung && !w.fields.rest_day);
  const moodScores = {
    'schlecht': 1,
    'okay': 2,
    'gut': 3,
    'brutal': 4
  };
  const avgMoodScore = workoutsWithMood.length > 0
    ? workoutsWithMood.reduce((sum, w) => sum + (moodScores[w.fields.stimmung!] || 0), 0) / workoutsWithMood.length
    : 0;
  const avgMoodText = avgMoodScore >= 3.5 ? 'Brutal' : avgMoodScore >= 2.5 ? 'Gut' : avgMoodScore >= 1.5 ? 'Okay' : 'Schlecht';

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-950 dark:to-slate-900">
      <div className="container mx-auto p-4 md:p-8 max-w-7xl">
        {/* Header */}
        <div className="mb-8">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <h1 className="text-4xl font-bold bg-gradient-to-r from-blue-600 to-cyan-600 bg-clip-text text-transparent">
                Fitness & Ernährungs-Tracker
              </h1>
              <p className="text-muted-foreground mt-2">
                Dein Fortschritt auf einen Blick
              </p>
            </div>
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <Button size="lg" className="gap-2">
                  <Plus className="h-5 w-5" />
                  Neues Workout
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-[500px]">
                <DialogHeader>
                  <DialogTitle>Neues Workout erstellen</DialogTitle>
                  <DialogDescription>
                    Trage die Details deines heutigen Trainings ein.
                  </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="grid gap-2">
                    <Label htmlFor="datum">Datum</Label>
                    <Input
                      id="datum"
                      type="date"
                      value={workoutForm.datum}
                      onChange={(e) => setWorkoutForm({ ...workoutForm, datum: e.target.value })}
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="typ">Trainingstyp</Label>
                    <select
                      id="typ"
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      value={workoutForm.typ}
                      onChange={(e) => setWorkoutForm({ ...workoutForm, typ: e.target.value as any })}
                    >
                      <option value="push">Push</option>
                      <option value="pull">Pull</option>
                      <option value="beine">Beine</option>
                      <option value="ganzkoerper">Ganzkörper</option>
                      <option value="oberkoerper">Oberkörper</option>
                      <option value="unterkoerper">Unterkörper</option>
                      <option value="cardio">Cardio</option>
                      <option value="sonstiges">Sonstiges</option>
                    </select>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="dauer">Dauer (Minuten)</Label>
                    <Input
                      id="dauer"
                      type="number"
                      value={workoutForm.dauer_minuten}
                      onChange={(e) => setWorkoutForm({ ...workoutForm, dauer_minuten: parseInt(e.target.value) || 0 })}
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="stimmung">Stimmung</Label>
                    <select
                      id="stimmung"
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      value={workoutForm.stimmung}
                      onChange={(e) => setWorkoutForm({ ...workoutForm, stimmung: e.target.value as any })}
                    >
                      <option value="schlecht">Schlecht</option>
                      <option value="okay">Okay</option>
                      <option value="gut">Gut</option>
                      <option value="brutal">Brutal</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      id="rest_day"
                      type="checkbox"
                      checked={workoutForm.rest_day}
                      onChange={(e) => setWorkoutForm({ ...workoutForm, rest_day: e.target.checked })}
                      className="h-4 w-4 rounded border-gray-300"
                    />
                    <Label htmlFor="rest_day">Ruhetag</Label>
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
                    Abbrechen
                  </Button>
                  <Button onClick={handleCreateWorkout}>
                    Workout erstellen
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {/* Trainings diese Woche */}
          <Card className="border-l-4 border-l-blue-500">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Dumbbell className="h-4 w-4 text-blue-500" />
                Trainings diese Woche
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{thisWeekWorkouts.length}</div>
              <p className="text-xs text-muted-foreground mt-1">
                {activeZiel?.fields.trainingstage_pro_woche && (
                  <>Ziel: {activeZiel.fields.trainingstage_pro_woche} Tage</>
                )}
              </p>
              {activeZiel?.fields.trainingstage_pro_woche && (
                <div className="mt-2">
                  <div className="h-2 bg-secondary rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-500 transition-all"
                      style={{
                        width: `${Math.min(100, (thisWeekWorkouts.length / activeZiel.fields.trainingstage_pro_woche) * 100)}%`
                      }}
                    />
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Heutige Kalorien */}
          <Card className="border-l-4 border-l-orange-500">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Flame className="h-4 w-4 text-orange-500" />
                Heutige Kalorien
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{todayKalorien.toLocaleString()}</div>
              <p className="text-xs text-muted-foreground mt-1">
                {activeZiel?.fields.taeglich_kalorien && (
                  <>Ziel: {activeZiel.fields.taeglich_kalorien.toLocaleString()} kcal</>
                )}
              </p>
              <p className="text-xs text-muted-foreground">
                Protein: {todayProtein}g
                {activeZiel?.fields.taeglich_protein && <> / {activeZiel.fields.taeglich_protein}g</>}
              </p>
            </CardContent>
          </Card>

          {/* Aktuelles Gewicht */}
          <Card className="border-l-4 border-l-green-500">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Weight className="h-4 w-4 text-green-500" />
                Aktuelles Gewicht
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">
                {currentWeight ? `${currentWeight.toFixed(1)} kg` : 'N/A'}
              </div>
              {weightChange !== 0 && (
                <div className={`flex items-center gap-1 text-sm mt-1 ${weightChange > 0 ? 'text-red-600' : 'text-green-600'}`}>
                  {weightChange > 0 ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
                  {Math.abs(weightChange).toFixed(1)} kg (30 Tage)
                </div>
              )}
            </CardContent>
          </Card>

          {/* Workout-Stimmung */}
          <Card className="border-l-4 border-l-purple-500">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Zap className="h-4 w-4 text-purple-500" />
                Ø Workout-Stimmung
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{avgMoodText}</div>
              <p className="text-xs text-muted-foreground mt-1">
                {workoutsWithMood.length} Workouts ausgewertet
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Aktives Ziel */}
        {activeZiel && (
          <Card className="mb-8 border-t-4 border-t-blue-600">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Target className="h-5 w-5" />
                Aktives Ziel
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">Tägliche Kalorien</p>
                  <p className="text-2xl font-bold">{activeZiel.fields.taeglich_kalorien || 'N/A'}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Tägliches Protein</p>
                  <p className="text-2xl font-bold">{activeZiel.fields.taeglich_protein || 'N/A'}g</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Trainingstage/Woche</p>
                  <p className="text-2xl font-bold">{activeZiel.fields.trainingstage_pro_woche || 'N/A'}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Schlafziel</p>
                  <p className="text-2xl font-bold">{activeZiel.fields.schlaf_ziel_stunden || 'N/A'}h</p>
                </div>
              </div>
              {activeZiel.fields.notizen && (
                <p className="text-sm text-muted-foreground mt-4 p-3 bg-muted rounded-lg">
                  {activeZiel.fields.notizen}
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {/* Charts - Zeile 1 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          {/* Gewichtsverlauf */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Weight className="h-5 w-5" />
                Gewichtsverlauf (30 Tage)
              </CardTitle>
              <CardDescription>Deine Gewichtsentwicklung</CardDescription>
            </CardHeader>
            <CardContent>
              {gewichtChartData.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={gewichtChartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="datum" />
                    <YAxis domain={['dataMin - 1', 'dataMax + 1']} />
                    <Tooltip />
                    <Line type="monotone" dataKey="gewicht" stroke="#10b981" strokeWidth={2} name="Gewicht (kg)" />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-[300px] flex items-center justify-center text-muted-foreground">
                  Keine Gewichtsdaten vorhanden
                </div>
              )}
            </CardContent>
          </Card>

          {/* Workout-Typen Verteilung */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-5 w-5" />
                Workout-Typen (30 Tage)
              </CardTitle>
              <CardDescription>Verteilung deiner Trainingstypen</CardDescription>
            </CardHeader>
            <CardContent>
              {workoutTypeData.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={workoutTypeData}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={(data) => `${data.name}: ${data.value}`}
                      outerRadius={100}
                      fill="#8884d8"
                      dataKey="value"
                    >
                      {workoutTypeData.map((_entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-[300px] flex items-center justify-center text-muted-foreground">
                  Keine Workout-Daten vorhanden
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Charts - Zeile 2 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          {/* Wöchentliche Trainingshäufigkeit */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calendar className="h-5 w-5" />
                Wöchentliche Trainingsfrequenz
              </CardTitle>
              <CardDescription>Anzahl und Dauer (8 Wochen)</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={weeklyWorkoutData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="woche" />
                  <YAxis yAxisId="left" />
                  <YAxis yAxisId="right" orientation="right" />
                  <Tooltip />
                  <Legend />
                  <Bar yAxisId="left" dataKey="anzahl" fill="#3b82f6" name="Anzahl Workouts" />
                  <Bar yAxisId="right" dataKey="dauer" fill="#8b5cf6" name="Dauer (min)" />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Tägliche Kalorien & Protein */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Utensils className="h-5 w-5" />
                Kalorien & Protein (14 Tage)
              </CardTitle>
              <CardDescription>Deine Ernährung im Überblick</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={kalorienChartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="datum" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="kalorien" stroke="#f97316" strokeWidth={2} name="Kalorien" />
                  <Line type="monotone" dataKey="protein" stroke="#06b6d4" strokeWidth={2} name="Protein (g)" />
                  {activeZiel?.fields.taeglich_kalorien && (
                    <Line
                      type="monotone"
                      dataKey="ziel_kalorien"
                      stroke="#f97316"
                      strokeWidth={1}
                      strokeDasharray="5 5"
                      name="Ziel Kalorien"
                    />
                  )}
                  {activeZiel?.fields.taeglich_protein && (
                    <Line
                      type="monotone"
                      dataKey="ziel_protein"
                      stroke="#06b6d4"
                      strokeWidth={1}
                      strokeDasharray="5 5"
                      name="Ziel Protein"
                    />
                  )}
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>

        {/* Bottom Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Top 3 Übungen */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Dumbbell className="h-5 w-5" />
                Top 3 Übungen
              </CardTitle>
              <CardDescription>Deine häufigsten Übungen</CardDescription>
            </CardHeader>
            <CardContent>
              {topUebungen.length > 0 ? (
                <div className="space-y-3">
                  {topUebungen.map((uebung, index) => (
                    <div key={index} className="flex items-center justify-between p-3 bg-secondary rounded-lg">
                      <div className="flex items-center gap-3">
                        <div className="flex items-center justify-center w-8 h-8 rounded-full bg-primary text-primary-foreground font-bold">
                          {index + 1}
                        </div>
                        <span className="font-medium">{uebung.name}</span>
                      </div>
                      <Badge variant="outline">{uebung.count}x</Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center text-muted-foreground py-8">
                  Noch keine Übungen geloggt
                </div>
              )}
            </CardContent>
          </Card>

          {/* Letzte Workouts */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-5 w-5" />
                Letzte Workouts
              </CardTitle>
              <CardDescription>Deine letzten 5 Trainings</CardDescription>
            </CardHeader>
            <CardContent>
              {recentWorkouts.length > 0 ? (
                <div className="space-y-3">
                  {recentWorkouts.slice(0, 5).map((workout) => (
                    <div key={workout.record_id} className="flex items-center justify-between p-3 bg-secondary rounded-lg">
                      <div>
                        <p className="font-medium capitalize">{workout.fields.typ || 'N/A'}</p>
                        <p className="text-xs text-muted-foreground">
                          {workout.fields.datum && format(new Date(workout.fields.datum), 'dd.MM.yyyy', { locale: de })}
                        </p>
                      </div>
                      <div className="text-right">
                        <Badge variant="outline">{workout.fields.dauer_minuten || 0} min</Badge>
                        {workout.fields.stimmung && (
                          <p className="text-xs text-muted-foreground mt-1 capitalize">{workout.fields.stimmung}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center text-muted-foreground py-8">
                  Noch keine Workouts vorhanden
                </div>
              )}
            </CardContent>
          </Card>

          {/* Statistiken */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Target className="h-5 w-5" />
                Statistiken
              </CardTitle>
              <CardDescription>Gesamtübersicht</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Gesamt Workouts</span>
                  <span className="text-2xl font-bold">{data.workouts.filter(w => !w.fields.rest_day).length}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Gesamt Übungen</span>
                  <span className="text-2xl font-bold">{data.uebungen.length}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Geloggte Sätze</span>
                  <span className="text-2xl font-bold">{data.workoutLogs.length}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Ernährungseinträge</span>
                  <span className="text-2xl font-bold">{data.ernaehrung.length}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Körperdaten</span>
                  <span className="text-2xl font-bold">{data.koerperdaten.length}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
