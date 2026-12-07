import React, { useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, Modal, PanResponder, SafeAreaView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View, ScrollView, Share } from 'react-native';
import { GLView } from 'expo-gl';
import { Renderer } from 'expo-three';
import * as THREE from 'three';

type Primitive = 'Box' | 'Sphere' | 'Cylinder' | 'Spawn';
type Project = { id: string; name: string; objects: SceneObject[]; script: string; updatedAt: string };
type SceneObject = { id: string; name: string; type: Primitive; position: [number, number, number]; rotation: [number, number, number]; scale: [number, number, number]; color?: string };

const PROJECT_KEY = 'minlu-studio-projects-v1';
const DEFAULT_SCRIPT = `-- Minlu Studio | Luau editor
print("Hello, Minlu!")`;

const makeObject = (type: Primitive, n: number): SceneObject => ({
  id: String(Date.now()) + '-' + n, name: type + n, type,
  position: type === 'Spawn' ? [0, 0.15, 0] : [n * 1.4, 0.6, 0], rotation: [0, 0, 0], scale: type === 'Spawn' ? [4, 0.3, 4] : [1, 1, 1], color: type === 'Spawn' ? '#38c9a0' : '#47c7df'
});

export default function App() {
  const [objects, setObjects] = useState<SceneObject[]>([makeObject('Spawn', 0)]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProjectId, setActiveProjectId] = useState('');
  const [createProjectVisible, setCreateProjectVisible] = useState(false);
  const [projectNameDraft, setProjectNameDraft] = useState('');
  const [renameProjectVisible, setRenameProjectVisible] = useState(false);
  const [renameProjectId, setRenameProjectId] = useState('');
  const [renameProjectDraft, setRenameProjectDraft] = useState('');
  const [renameObjectVisible, setRenameObjectVisible] = useState(false);
  const [importVisible, setImportVisible] = useState(false);
  const [importDraft, setImportDraft] = useState('');
  const [playing, setPlaying] = useState(false);
  const [playerPosition, setPlayerPosition] = useState<[number, number, number]>([0, 1, 0]);
  const [renameObjectDraft, setRenameObjectDraft] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<SceneObject[][]>([]);
  const [redoStack, setRedoStack] = useState<SceneObject[][]>([]);
  const previousObjectsRef = useRef<SceneObject[] | null>(null);
  const skipHistoryRef = useRef(false);
  const [activeTab, setActiveTab] = useState<'Explorer' | 'Properties' | 'Script'>('Explorer');
  const [script, setScript] = useState('-- Minlu Studio | Luau editor\nprint("Hello, Minlu!")');
  const [angle, setAngle] = useState({ x: 0.45, y: 0.7 });
  const loadedRef = useRef(false);
  const editorState = useRef({ objects, selectedId, angle, playing, playerPosition });
  editorState.current = { objects, selectedId, angle, playing, playerPosition };
  const selected = objects.find(o => o.id === selectedId);

  useEffect(() => {
    AsyncStorage.getItem(PROJECT_KEY).then(async raw => {
      let saved: Project[] = raw ? JSON.parse(raw) : [];
      if (!saved.length) {
        const legacyRaw = await AsyncStorage.getItem('minlu-studio-project-v1');
        const legacy = legacyRaw ? JSON.parse(legacyRaw) : null;
        saved = [{ id: 'project-' + Date.now(), name: 'My First Game', objects: legacy?.objects || [makeObject('Spawn', 0)], script: legacy?.script || DEFAULT_SCRIPT, updatedAt: new Date().toISOString() }];
      }
      setProjects(saved);
      const first = saved[0]; skipHistoryRef.current = true; previousObjectsRef.current = first.objects; setUndoStack([]); setRedoStack([]); setActiveProjectId(first.id); setObjects(first.objects); setScript(first.script || DEFAULT_SCRIPT); setSelectedId(first.objects?.[0]?.id || null);
      loadedRef.current = true;
    }).catch(() => { loadedRef.current = true; Alert.alert('Project load failed', 'The saved projects could not be opened.'); });
  }, []);

  useEffect(() => {
    if (skipHistoryRef.current) { skipHistoryRef.current = false; previousObjectsRef.current = objects; return; }
    if (previousObjectsRef.current && previousObjectsRef.current !== objects) {
      setUndoStack(stack => [...stack.slice(-49), previousObjectsRef.current as SceneObject[]]);
      setRedoStack([]);
    }
    previousObjectsRef.current = objects;
  }, [objects]);

  useEffect(() => {
    if (!loadedRef.current || !activeProjectId) return;
    const timer = setTimeout(() => {
      const current: Project = { id: activeProjectId, name: projects.find(p => p.id === activeProjectId)?.name || 'Untitled Game', objects, script, updatedAt: new Date().toISOString() };
      const next = [...projects.filter(p => p.id !== activeProjectId), current];
      setProjects(next); AsyncStorage.setItem(PROJECT_KEY, JSON.stringify(next)).catch(() => {});
    }, 500);
    return () => clearTimeout(timer);
  }, [objects, script, activeProjectId]);

  const createProject = () => {
    const name = projectNameDraft.trim();
    if (!name) { Alert.alert('Project name required', 'Enter a name for your game project.'); return; }
    const id = 'project-' + Date.now(), spawn = makeObject('Spawn', 0);
    const next = [...projects.map(p => p.id === activeProjectId ? { ...p, objects, script, updatedAt: new Date().toISOString() } : p), { id, name, objects: [spawn], script: DEFAULT_SCRIPT, updatedAt: new Date().toISOString() }];
    skipHistoryRef.current = true; previousObjectsRef.current = [spawn]; setUndoStack([]); setRedoStack([]); setProjects(next); setActiveProjectId(id); setObjects([spawn]); setScript(DEFAULT_SCRIPT); setSelectedId(spawn.id); setProjectNameDraft(''); setCreateProjectVisible(false); setActiveTab('Explorer');
    AsyncStorage.setItem(PROJECT_KEY, JSON.stringify(next)).catch(() => Alert.alert('Save failed', 'Could not save the new project.'));
  };
  const beginRenameProject = (project: Project) => {
    setRenameProjectId(project.id);
    setRenameProjectDraft(project.name);
    setRenameProjectVisible(true);
  };
  const renameSelectedObject = () => {
    if (!selected) return;
    setRenameObjectDraft(selected.name);
    setRenameObjectVisible(true);
  };
  const commitObjectRename = () => {
    const name = renameObjectDraft.trim();
    if (!name || !selected) { Alert.alert('Object name required', 'Enter a name for this object.'); return; }
    setObjects(prev => prev.map(o => o.id === selected.id ? { ...o, name } : o));
    setRenameObjectVisible(false);
  };
  const duplicateSelected = () => {
    if (!selected) return;
    const copy: SceneObject = { ...selected, id: String(Date.now()) + '-copy', name: selected.name + ' Copy', position: [selected.position[0] + 1.5, selected.position[1], selected.position[2] + 1.5], rotation: [...selected.rotation] as [number, number, number], scale: [...selected.scale] as [number, number, number] };
    setObjects(prev => [...prev, copy]);
    setSelectedId(copy.id);
    setActiveTab('Properties');
  };
  const renameProject = () => {
    const name = renameProjectDraft.trim();
    if (!name) { Alert.alert('Project name required', 'Enter a name for your game project.'); return; }
    const next = projects.map(p => p.id === renameProjectId ? { ...p, name, updatedAt: new Date().toISOString() } : p);
    setProjects(next);
    AsyncStorage.setItem(PROJECT_KEY, JSON.stringify(next)).catch(() => Alert.alert('Save failed', 'Could not save the project name.'));
    setRenameProjectVisible(false);
  };
  const switchProject = (project: Project) => {
    const next = projects.map(p => p.id === activeProjectId ? { ...p, objects, script, updatedAt: new Date().toISOString() } : p);
    skipHistoryRef.current = true; previousObjectsRef.current = project.objects; setUndoStack([]); setRedoStack([]); setProjects(next); setActiveProjectId(project.id); setObjects(project.objects); setScript(project.script || DEFAULT_SCRIPT); setSelectedId(project.objects?.[0]?.id || null);
    AsyncStorage.setItem(PROJECT_KEY, JSON.stringify(next)).catch(() => {});
  };

  const undo = () => {
    if (!undoStack.length) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack(stack => stack.slice(0, -1)); setRedoStack(stack => [...stack, objects]);
    skipHistoryRef.current = true; previousObjectsRef.current = previous; setObjects(previous);
    setSelectedId(previous[0]?.id || null);
  };
  const redo = () => {
    if (!redoStack.length) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack(stack => stack.slice(0, -1)); setUndoStack(stack => [...stack, objects]);
    skipHistoryRef.current = true; previousObjectsRef.current = next; setObjects(next);
    setSelectedId(next[0]?.id || null);
  };
  const exportProject = async () => {
    const payload = { format: 'minlu-project', version: 1, name: projects.find(p => p.id === activeProjectId)?.name || 'Untitled Game', objects, script, exportedAt: new Date().toISOString() };
    try { await Share.share({ title: payload.name + ' - Minlu Studio Project', message: JSON.stringify(payload, null, 2) }); }
    catch { Alert.alert('Export failed', 'Could not open the Android share menu.'); }
  };
  const importProject = () => {
    try {
      const data = JSON.parse(importDraft);
      if (data.format !== 'minlu-project' || !Array.isArray(data.objects) || typeof data.script !== 'string') throw new Error('Invalid project format');
      const valid = data.objects.every((o: any) => o && typeof o.id === 'string' && typeof o.name === 'string' && ['Box','Sphere','Cylinder','Spawn'].includes(o.type) && Array.isArray(o.position) && o.position.length === 3 && Array.isArray(o.rotation) && o.rotation.length === 3 && Array.isArray(o.scale) && o.scale.length === 3);
      if (!valid) throw new Error('Invalid scene objects');
      const id = 'project-' + Date.now();
      const imported: Project = { id, name: typeof data.name === 'string' && data.name.trim() ? data.name.trim() : 'Imported Game', objects: data.objects, script: data.script, updatedAt: new Date().toISOString() };
      const next = [...projects.map(p => p.id === activeProjectId ? { ...p, objects, script } : p), imported];
      skipHistoryRef.current = true; previousObjectsRef.current = imported.objects; setUndoStack([]); setRedoStack([]); setProjects(next); setActiveProjectId(id); setObjects(imported.objects); setScript(imported.script); setSelectedId(imported.objects[0]?.id || null);
      AsyncStorage.setItem(PROJECT_KEY, JSON.stringify(next)).catch(() => Alert.alert('Save failed', 'Imported project could not be saved.'));
      setImportVisible(false); setImportDraft(''); setActiveTab('Explorer'); Alert.alert('Import complete', 'The project has been added to your project list.');
    } catch { Alert.alert('Invalid project', 'Paste a valid Minlu Studio project JSON export.'); }
  };
  const togglePlay = () => {
    if (!playing) { const spawn = objects.find(o => o.type === 'Spawn'); setPlayerPosition([spawn?.position[0] || 0, (spawn?.position[1] || 0) + 1.2, spawn?.position[2] || 0]); }
    setPlaying(value => !value);
  };
  const movePlayer = (dx: number, dz: number) => setPlayerPosition(p => [p[0] + dx, p[1], p[2] + dz]);
  const jumpPlayer = () => { setPlayerPosition(p => [p[0], p[1] + 1.5, p[2]]); setTimeout(() => setPlayerPosition(p => [p[0], Math.max(1, p[1] - 1.5), p[2]]), 350); };

  const setSelectedColor = (color: string) => {
    if (!selected) return;
    setObjects(prev => prev.map(o => o.id === selected.id ? { ...o, color } : o));
  };

  const add = (type: Primitive) => {
    const next = makeObject(type, objects.length + 1);
    setObjects(prev => [...prev, next]);
    setSelectedId(next.id);
    setActiveTab('Properties');
  };
  const patchSelected = (key: 'position' | 'rotation' | 'scale', axis: number, value: string) => {
    const num = Number(value);
    if (!Number.isFinite(num) || !selected) return;
    setObjects(prev => prev.map(o => o.id === selected.id ? { ...o, [key]: o[key].map((v, i) => i === axis ? num : v) as [number, number, number] } : o));
  };
  const removeSelected = () => {
    if (!selected) return;
    const next = objects.filter(o => o.id !== selected.id);
    setObjects(next);
    setSelectedId(next[0]?.id || null);
  };

  const pan = useRef({ x: 0, y: 0 });
  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: () => { pan.current = { x: 0, y: 0 }; },
    onPanResponderMove: (_, g) => {
      setAngle(a => ({ x: Math.max(-1.25, Math.min(1.25, a.x + (g.dy - pan.current.y) * 0.004)), y: a.y + (g.dx - pan.current.x) * 0.004 }));
      pan.current = { x: g.dx, y: g.dy };
    }
  }), []);

  const onContextCreate = async (gl: any) => {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x10131d);
    const camera = new THREE.PerspectiveCamera(50, gl.drawingBufferWidth / gl.drawingBufferHeight, 0.1, 1000);
    const renderer = new Renderer({ gl });
    renderer.setSize(gl.drawingBufferWidth, gl.drawingBufferHeight);
    renderer.setClearColor(0x10131d);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x38405a, 2));
    const light = new THREE.DirectionalLight(0xffffff, 2.2);
    light.position.set(5, 8, 6);
    scene.add(light);
    scene.add(new THREE.GridHelper(30, 30, 0x53617c, 0x293247));
    scene.add(new THREE.AxesHelper(2));
    const group = new THREE.Group();
    scene.add(group);
    const player = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.8, 4, 8), new THREE.MeshStandardMaterial({ color: 0x8b6cff }));
    body.position.y = 0.72; player.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), new THREE.MeshStandardMaterial({ color: 0xffd7b5 }));
    head.position.y = 1.38; player.add(head); scene.add(player);
    let lastSignature = '';
    let frame = 0;

    const syncObjects = (items: SceneObject[], selected: string | null) => {
      const signature = JSON.stringify([items, selected]);
      if (signature === lastSignature) return;
      lastSignature = signature;
      group.children.forEach(child => {
        const mesh = child as THREE.Mesh;
        mesh.geometry?.dispose();
        const material = mesh.material;
        if (Array.isArray(material)) material.forEach(m => m.dispose());
        else material?.dispose();
      });
      group.clear();
      items.forEach(o => {
        const geometry = (o.type === 'Box' || o.type === 'Spawn') ? new THREE.BoxGeometry(1, 1, 1) : o.type === 'Sphere' ? new THREE.SphereGeometry(0.65, 24, 16) : new THREE.CylinderGeometry(0.55, 0.55, 1, 24);
        const material = new THREE.MeshStandardMaterial({ color: o.color || (o.type === 'Spawn' ? '#38c9a0' : '#47c7df'), emissive: o.id === selected ? 0x24174f : 0x000000, roughness: 0.55, metalness: 0.12 });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(...o.position);
        mesh.rotation.set(...o.rotation);
        mesh.scale.set(...o.scale);
        group.add(mesh);
      });
    };

    const render = () => {
      frame = requestAnimationFrame(render);
      const state = editorState.current;
      syncObjects(state.objects, state.selectedId);
      const radius = 11;
      player.visible = state.playing;
      player.position.set(...state.playerPosition);
      camera.position.set(radius * Math.cos(state.angle.x) * Math.sin(state.angle.y) + (state.playing ? state.playerPosition[0] : 0), radius * Math.sin(state.angle.x) + 3 + (state.playing ? state.playerPosition[1] - 1 : 0), radius * Math.cos(state.angle.x) * Math.cos(state.angle.y) + (state.playing ? state.playerPosition[2] : 0));
      camera.lookAt(state.playing ? state.playerPosition[0] : 0, state.playing ? state.playerPosition[1] : 0.5, state.playing ? state.playerPosition[2] : 0);
      renderer.render(scene, camera);
      gl.endFrameEXP();
    };
    render();
    return () => {
      cancelAnimationFrame(frame);
      renderer.dispose?.();
    };
  };

  const saveProject = async () => {
    try {
      const next = projects.map(p => p.id === activeProjectId ? { ...p, objects, script, updatedAt: new Date().toISOString() } : p);
      setProjects(next);
      await AsyncStorage.setItem(PROJECT_KEY, JSON.stringify(next));
      Alert.alert('Saved', 'Project saved on this device.');
    } catch {
      Alert.alert('Save failed', 'Unable to save this project on the device.');
    }
  };
  const axisEditor = (label: string, key: 'position' | 'rotation' | 'scale') => (
    <View style={styles.propRow}>
      <Text style={styles.propLabel}>{label}</Text>
      <View style={styles.axisRow}>
        {(['X', 'Y', 'Z'] as const).map((axis, i) => (
          <View key={axis} style={styles.axisBox}>
            <Text style={styles.axisLabel}>{axis}</Text>
            <TextInput keyboardType="numeric" selectTextOnFocus value={String(selected?.[key][i] ?? '')} onChangeText={v => patchSelected(key, i, v)} style={styles.axisInput} />
          </View>
        ))}
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar hidden />
      <View style={styles.topbar}>
        <View style={styles.brand}><View style={styles.logo}><Text style={styles.logoText}>M</Text></View><View><Text style={styles.brandName}>MINLU STUDIO</Text><Text style={styles.brandSub}>{projects.find(p => p.id === activeProjectId)?.name || 'NEW GAME PROJECT'}</Text></View></View>
        <View style={styles.topActions}><Text style={styles.status}>● LOCAL PROJECT</Text><TouchableOpacity style={styles.saveButton} onPress={saveProject}><Text style={styles.saveText}>SAVE</Text></TouchableOpacity></View>
      </View>
      <View style={styles.workspace}>
        <View style={styles.viewport}>
          <View style={styles.viewportHeader}><Text style={styles.viewportTitle}>{playing ? 'LOCAL PLAY TEST' : '3D VIEWPORT'}</Text><Text style={styles.viewportHint}>{playing ? 'LOCAL PREVIEW ONLY' : 'DRAG TO ORBIT'}</Text><TouchableOpacity onPress={togglePlay} style={styles.playButton}><Text style={styles.playButtonText}>{playing ? 'STOP' : '▶ PLAY'}</Text></TouchableOpacity></View>
          <View style={styles.glWrap} {...responder.panHandlers}>
            <GLView style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} />
            {!playing && <View pointerEvents="none" style={styles.axisBadge}><Text style={styles.axisBadgeText}>X  Y  Z</Text></View>}
            {playing && <View style={styles.gameControls}><View style={styles.dpad}><TouchableOpacity style={styles.controlKey} onPress={() => movePlayer(0,-0.5)}><Text style={styles.controlText}>▲</Text></TouchableOpacity><View style={styles.controlRow}><TouchableOpacity style={styles.controlKey} onPress={() => movePlayer(-0.5,0)}><Text style={styles.controlText}>◀</Text></TouchableOpacity><TouchableOpacity style={styles.controlKey} onPress={() => movePlayer(0,0.5)}><Text style={styles.controlText}>▼</Text></TouchableOpacity><TouchableOpacity style={styles.controlKey} onPress={() => movePlayer(0.5,0)}><Text style={styles.controlText}>▶</Text></TouchableOpacity></View></View><TouchableOpacity style={styles.jumpKey} onPress={jumpPlayer}><Text style={styles.controlText}>JUMP</Text></TouchableOpacity></View>}
          </View>
          <View style={styles.toolbar}>
            <TouchableOpacity style={styles.tool} onPress={() => add('Box')}><Text style={styles.toolIcon}>▧</Text><Text style={styles.toolText}>BOX</Text></TouchableOpacity>
            <TouchableOpacity style={styles.tool} onPress={() => add('Sphere')}><Text style={styles.toolIcon}>◉</Text><Text style={styles.toolText}>SPHERE</Text></TouchableOpacity>
            <TouchableOpacity style={styles.tool} onPress={() => add('Cylinder')}><Text style={styles.toolIcon}>▤</Text><Text style={styles.toolText}>CYLINDER</Text></TouchableOpacity>
            <TouchableOpacity style={styles.tool} onPress={exportProject}><Text style={styles.toolIcon}>⇧</Text><Text style={styles.toolText}>EXPORT</Text></TouchableOpacity>
            <TouchableOpacity style={styles.tool} onPress={() => { setImportDraft(''); setImportVisible(true); }}><Text style={styles.toolIcon}>⇩</Text><Text style={styles.toolText}>IMPORT</Text></TouchableOpacity>
            <TouchableOpacity style={styles.tool} onPress={duplicateSelected}><Text style={styles.toolIcon}>▣</Text><Text style={styles.toolText}>DUPLICATE</Text></TouchableOpacity>
            <TouchableOpacity style={[styles.tool, !undoStack.length && styles.disabledTool]} onPress={undo} disabled={!undoStack.length}><Text style={styles.toolIcon}>↶</Text><Text style={styles.toolText}>UNDO</Text></TouchableOpacity>
            <TouchableOpacity style={[styles.tool, !redoStack.length && styles.disabledTool]} onPress={redo} disabled={!redoStack.length}><Text style={styles.toolIcon}>↷</Text><Text style={styles.toolText}>REDO</Text></TouchableOpacity>
            <View style={styles.toolDivider} />
            <TouchableOpacity style={styles.tool} onPress={() => setAngle({ x: 0.45, y: 0.7 })}><Text style={styles.toolIcon}>⌖</Text><Text style={styles.toolText}>RESET VIEW</Text></TouchableOpacity>
            <TouchableOpacity style={styles.tool} onPress={removeSelected}><Text style={styles.toolIcon}>⌫</Text><Text style={styles.toolText}>DELETE</Text></TouchableOpacity>
          </View>
        </View>
        <View style={styles.sidePanel}>
          <View style={styles.tabs}>
            {(['Explorer', 'Properties', 'Script'] as const).map(tab => <TouchableOpacity key={tab} onPress={() => setActiveTab(tab)} style={[styles.tab, activeTab === tab && styles.activeTab]}><Text style={[styles.tabText, activeTab === tab && styles.activeTabText]}>{tab}</Text></TouchableOpacity>)}
          </View>
          {activeTab === 'Explorer' && <ScrollView style={styles.panelBody}><Text style={styles.sectionLabel}>WORKSPACE</Text>{objects.map(o => <TouchableOpacity key={o.id} onPress={() => setSelectedId(o.id)} onLongPress={() => { setSelectedId(o.id); setRenameObjectDraft(o.name); setRenameObjectVisible(true); }} delayLongPress={450} style={[styles.treeItem, selectedId === o.id && styles.selectedTree]}><Text style={styles.treeIcon}>{o.type === 'Box' ? '▧' : o.type === 'Sphere' ? '◉' : o.type === 'Spawn' ? '⌖' : '▤'}</Text><Text style={styles.treeName}>{o.name}</Text><Text style={styles.treeType}>{o.type === 'Spawn' ? 'Spawn Point' : o.type}</Text></TouchableOpacity>)}</ScrollView>}
          {activeTab === 'Properties' && <ScrollView style={styles.panelBody}><Text style={styles.sectionLabel}>SELECTED OBJECT</Text><View style={styles.objectHeading}><Text style={styles.objectName}>{selected?.name || 'No object selected'}</Text>{selected && <TouchableOpacity onPress={renameSelectedObject} style={styles.renameObjectButton}><Text style={styles.renameObjectText}>RENAME</Text></TouchableOpacity>}</View>{selected && <><Text style={styles.propLabel}>COLOR</Text><View style={styles.colorRow}>{['#47c7df','#8b6cff','#38c9a0','#f2b84b','#f27c9b','#e8edf7','#3b465d'].map(color => <TouchableOpacity key={color} onPress={() => setSelectedColor(color)} style={[styles.colorSwatch,{backgroundColor:color},selected.color===color && styles.colorSwatchActive]} />)}</View>{axisEditor('POSITION', 'position') }{axisEditor('ROTATION', 'rotation')}{axisEditor('SCALE', 'scale')}<TouchableOpacity style={styles.deleteButton} onPress={removeSelected}><Text style={styles.deleteText}>DELETE OBJECT</Text></TouchableOpacity></>}</ScrollView>}
          {activeTab === 'Script' && <View style={styles.scriptPanel}><Text style={styles.sectionLabel}>LUAU EDITOR</Text><TextInput multiline value={script} onChangeText={setScript} autoCapitalize="none" autoCorrect={false} spellCheck={false} style={styles.codeInput} /><Text style={styles.scriptNote}>Editor only · Luau runtime is not connected yet</Text></View>}
        </View>
      </View>
      <Modal transparent visible={createProjectVisible} animationType="fade" onRequestClose={() => setCreateProjectVisible(false)}>
        <View style={styles.modalShade}><View style={styles.createCard}>
          <Text style={styles.createTitle}>Create new game</Text>
          <Text style={styles.createSubtitle}>Choose a project name. This will also be your game name.</Text>
          <TextInput value={projectNameDraft} onChangeText={setProjectNameDraft} placeholder="My new game" placeholderTextColor="#75809a" autoFocus style={styles.projectNameInput} />
          <View style={styles.modalActions}><TouchableOpacity onPress={() => setCreateProjectVisible(false)} style={styles.cancelButton}><Text style={styles.cancelText}>Cancel</Text></TouchableOpacity><TouchableOpacity onPress={createProject} style={styles.createButton}><Text style={styles.createButtonText}>Create project</Text></TouchableOpacity></View>
        </View></View>
      </Modal>
      <Modal transparent visible={renameProjectVisible} animationType="fade" onRequestClose={() => setRenameProjectVisible(false)}>
        <View style={styles.modalShade}><View style={styles.createCard}>
          <Text style={styles.createTitle}>Rename game project</Text>
          <Text style={styles.createSubtitle}>Press and hold a project tab to rename it.</Text>
          <TextInput value={renameProjectDraft} onChangeText={setRenameProjectDraft} placeholder="Game name" placeholderTextColor="#75809a" autoFocus style={styles.projectNameInput} />
          <View style={styles.modalActions}><TouchableOpacity onPress={() => setRenameProjectVisible(false)} style={styles.cancelButton}><Text style={styles.cancelText}>Cancel</Text></TouchableOpacity><TouchableOpacity onPress={renameProject} style={styles.createButton}><Text style={styles.createButtonText}>Save name</Text></TouchableOpacity></View>
        </View></View>
      </Modal>
      <Modal transparent visible={importVisible} animationType="fade" onRequestClose={() => setImportVisible(false)}><View style={styles.modalShade}><View style={styles.importCard}><Text style={styles.createTitle}>Import project JSON</Text><Text style={styles.createSubtitle}>Paste a Minlu Studio project export below.</Text><TextInput multiline value={importDraft} onChangeText={setImportDraft} autoCapitalize="none" autoCorrect={false} style={styles.importInput} placeholder="Paste project JSON here" placeholderTextColor="#75809a"/><View style={styles.modalActions}><TouchableOpacity onPress={() => setImportVisible(false)} style={styles.cancelButton}><Text style={styles.cancelText}>Cancel</Text></TouchableOpacity><TouchableOpacity onPress={importProject} style={styles.createButton}><Text style={styles.createButtonText}>Import project</Text></TouchableOpacity></View></View></View></Modal>
      <Modal transparent visible={renameObjectVisible} animationType="fade" onRequestClose={() => setRenameObjectVisible(false)}>
        <View style={styles.modalShade}><View style={styles.createCard}>
          <Text style={styles.createTitle}>Rename object</Text>
          <Text style={styles.createSubtitle}>Change the name shown in the Explorer.</Text>
          <TextInput value={renameObjectDraft} onChangeText={setRenameObjectDraft} placeholder="Object name" placeholderTextColor="#75809a" autoFocus style={styles.projectNameInput} />
          <View style={styles.modalActions}><TouchableOpacity onPress={() => setRenameObjectVisible(false)} style={styles.cancelButton}><Text style={styles.cancelText}>Cancel</Text></TouchableOpacity><TouchableOpacity onPress={commitObjectRename} style={styles.createButton}><Text style={styles.createButtonText}>Save name</Text></TouchableOpacity></View>
        </View></View>
      </Modal>
      <View style={styles.statusbar}><TouchableOpacity style={styles.projectPlus} onPress={() => setCreateProjectVisible(true)}><Text style={styles.projectPlusText}>＋</Text></TouchableOpacity><ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.projectStrip}>{projects.map(p => <TouchableOpacity key={p.id} onPress={() => switchProject(p)} onLongPress={() => beginRenameProject(p)} delayLongPress={450} style={[styles.projectChip, p.id === activeProjectId && styles.projectChipActive]}><Text style={[styles.projectChipText, p.id === activeProjectId && styles.projectChipTextActive]}>{p.name}</Text></TouchableOpacity>)}</ScrollView><Text style={styles.statusLeft}>MINLU STUDIO  •  BUILD 0.2.0</Text><Text style={styles.statusRight}>{objects.length} OBJECTS  •  LANDSCAPE MODE</Text></View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0b0d14' },
  topbar: { height: 54, backgroundColor: '#111522', borderBottomWidth: 1, borderBottomColor: '#252b3c', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  logo: { width: 32, height: 32, borderRadius: 9, backgroundColor: '#7558dc', alignItems: 'center', justifyContent: 'center' },
  logoText: { color: 'white', fontWeight: '900', fontSize: 19 },
  brandName: { color: '#f1f3fb', fontSize: 13, fontWeight: '900', letterSpacing: 1.5 },
  brandSub: { color: '#77819b', fontSize: 8, letterSpacing: 1.5, marginTop: 2 },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  status: { color: '#59d6a4', fontSize: 9, fontWeight: '800' },
  saveButton: { backgroundColor: '#7558dc', paddingHorizontal: 17, paddingVertical: 8, borderRadius: 7 },
  saveText: { color: 'white', fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  workspace: { flex: 1, flexDirection: 'row', padding: 8, gap: 8 },
  viewport: { flex: 1, backgroundColor: '#10131d', borderWidth: 1, borderColor: '#262d40', borderRadius: 10, overflow: 'hidden' },
  viewportHeader: { height: 32, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#171c2a' },
  viewportTitle: { color: '#b9c2d8', fontSize: 9, fontWeight: '900', letterSpacing: 1.2 },
  viewportHint: { color: '#707b95', fontSize: 8, letterSpacing: 1 },
  glWrap: { flex: 1, overflow: 'hidden' },
  axisBadge: { position: 'absolute', top: 9, left: 9, backgroundColor: '#171c2acc', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 5 },
  axisBadgeText: { color: '#a9b5d0', fontSize: 9, fontWeight: '800' },
  toolbar: { height: 55, borderTopWidth: 1, borderTopColor: '#262d40', backgroundColor: '#151a27', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly' },
  tool: { minWidth: 48, alignItems: 'center', justifyContent: 'center', gap: 2 },
  toolIcon: { color: '#b8a7ff', fontSize: 17 },
  toolText: { color: '#9ba6c0', fontSize: 7, fontWeight: '900', letterSpacing: 0.5 },
  toolDivider: { height: 28, width: 1, backgroundColor: '#30384c' },
  disabledTool: { opacity: 0.3 },
  playButton: { backgroundColor: '#38a879', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 5 },
  playButtonText: { color: '#fff', fontSize: 8, fontWeight: '900' },
  gameControls: { position: 'absolute', left: 14, right: 14, bottom: 14, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  dpad: { alignItems: 'center', gap: 5 },
  controlRow: { flexDirection: 'row', gap: 5 },
  controlKey: { width: 34, height: 34, borderRadius: 8, backgroundColor: '#252d40dd', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#8b79cf' },
  controlText: { color: '#fff', fontSize: 10, fontWeight: '900' },
  jumpKey: { width: 58, height: 42, borderRadius: 22, backgroundColor: '#7558dcdd', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#b6a5ff' },
  importCard: { width: '82%', maxWidth: 560, height: '80%', backgroundColor: '#151b2a', borderColor: '#353d56', borderWidth: 1, borderRadius: 14, padding: 20 },
  importInput: { flex: 1, backgroundColor: '#0b101c', borderWidth: 1, borderColor: '#3b4560', borderRadius: 8, padding: 12, color: '#fff', fontSize: 10, textAlignVertical: 'top', fontFamily: 'monospace' },
  colorRow: { flexDirection: 'row', gap: 7, marginBottom: 15 },
  colorSwatch: { width: 19, height: 19, borderRadius: 10, borderWidth: 1, borderColor: '#59647d' },
  colorSwatchActive: { borderWidth: 3, borderColor: '#ffffff' },
  sidePanel: { width: '31%', minWidth: 190, maxWidth: 280, backgroundColor: '#121725', borderWidth: 1, borderColor: '#262d40', borderRadius: 10, overflow: 'hidden' },
  tabs: { height: 37, flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#2a3145' },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  activeTab: { borderBottomWidth: 2, borderBottomColor: '#9277ff' },
  tabText: { color: '#7f8aa4', fontSize: 9, fontWeight: '700' },
  activeTabText: { color: '#d4caff' },
  panelBody: { padding: 11 },
  sectionLabel: { color: '#7c88a3', fontSize: 8, fontWeight: '900', letterSpacing: 1.4, marginBottom: 10 },
  treeItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, paddingHorizontal: 8, borderRadius: 6, gap: 8 },
  selectedTree: { backgroundColor: '#292443' },
  treeIcon: { color: '#a895ff', fontSize: 13 },
  treeName: { color: '#e0e5f2', fontSize: 10, flex: 1, fontWeight: '600' },
  treeType: { color: '#78839d', fontSize: 8 },
  objectHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  objectName: { color: '#f1f3fb', fontSize: 13, fontWeight: '800', flex: 1 },
  renameObjectButton: { backgroundColor: '#292443', paddingHorizontal: 9, paddingVertical: 6, borderRadius: 5 },
  renameObjectText: { color: '#cfc3ff', fontSize: 8, fontWeight: '900' },
  propRow: { marginBottom: 15 },
  axisRow: { flexDirection: 'row', gap: 6 },
  propLabel: { color: '#8792ad', fontSize: 8, fontWeight: '900', letterSpacing: 1, marginBottom: 7 },
  axisBox: { flex: 1, backgroundColor: '#1b2233', borderRadius: 5, paddingHorizontal: 6, paddingVertical: 5 },
  axisLabel: { color: '#8490aa', fontSize: 8, marginBottom: 3 },
  axisInput: { color: '#f0f2fa', fontSize: 10, padding: 0, minHeight: 19 },
  deleteButton: { marginTop: 6, backgroundColor: '#422332', padding: 10, borderRadius: 6, alignItems: 'center' },
  deleteText: { color: '#ff9db3', fontSize: 9, fontWeight: '900' },
  scriptPanel: { flex: 1, padding: 11 },
  codeInput: { flex: 1, backgroundColor: '#0a0d15', borderWidth: 1, borderColor: '#30384c', borderRadius: 7, color: '#b9e5d4', padding: 9, fontSize: 10, textAlignVertical: 'top', fontFamily: 'monospace' },
  scriptNote: { color: '#77819b', fontSize: 8, marginTop: 8 },
  statusbar: { height: 34, backgroundColor: '#111522', borderTopWidth: 1, borderTopColor: '#252b3c', paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  projectPlus: { width: 25, height: 25, borderRadius: 6, backgroundColor: '#7558dc', alignItems: 'center', justifyContent: 'center', marginRight: 7 },
  projectPlusText: { color: '#fff', fontSize: 19, lineHeight: 22, fontWeight: '700' },
  projectStrip: { flexGrow: 0, maxWidth: '44%', marginRight: 8 },
  projectChip: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 5, backgroundColor: '#1b2233', marginRight: 5 },
  projectChipActive: { backgroundColor: '#392e63' },
  projectChipText: { color: '#929db6', fontSize: 8, fontWeight: '700' },
  projectChipTextActive: { color: '#e1d9ff' },
  modalShade: { flex: 1, backgroundColor: '#000b', alignItems: 'center', justifyContent: 'center', padding: 24 },
  createCard: { width: '70%', maxWidth: 440, backgroundColor: '#151b2a', borderColor: '#353d56', borderWidth: 1, borderRadius: 14, padding: 20 },
  createTitle: { color: '#f4f5fb', fontSize: 18, fontWeight: '900', marginBottom: 7 },
  createSubtitle: { color: '#9aa5bd', fontSize: 11, marginBottom: 16 },
  projectNameInput: { backgroundColor: '#0b101c', borderWidth: 1, borderColor: '#3b4560', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 11, color: '#fff', fontSize: 13 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 9, marginTop: 17 },
  cancelButton: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 7, backgroundColor: '#252d40' },
  cancelText: { color: '#c4cbe0', fontSize: 10, fontWeight: '700' },
  createButton: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 7, backgroundColor: '#7558dc' },
  createButtonText: { color: '#fff', fontSize: 10, fontWeight: '900' },
  statusLeft: { color: '#737f99', fontSize: 7, fontWeight: '800', letterSpacing: 0.7 },
  statusRight: { color: '#8f9ab2', fontSize: 7, fontWeight: '800', letterSpacing: 0.7 }
});
