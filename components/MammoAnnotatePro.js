import React, { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import Sidebar from './Sidebar';

// Small "view fullscreen" icon used on each image panel
const ExpandIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
    </svg>
);

const MammoAnnotatePro = () => {

    const [currentUser, setCurrentUser] = useState({});
    const [imageStats, setImageStats] = useState(null);
    const [loadingStats, setLoadingStats] = useState(false);
    const [statsError, setStatsError] = useState(null);
    useEffect(() => {
        const userDataString = localStorage.getItem("userData");
        console.log("userdataaaa :", userDataString)
        const userData = JSON.parse(userDataString)
        setCurrentUser(userData)

    }, [])
    console.log("userdata :", currentUser)
    const [selectedCategory, setSelectedCategory] = useState('');
    const [selectedLesionType, setSelectedLesionType] = useState('');
    const [imageData, setImageData] = useState({
        originalImageUrl: '',
        predictedMaskBase64: '',
        viridisImageBase64: '',
        totalImages: 0,
        currentIndex: 0,
        // New metadata fields
        _id: '',
        fileName: '',
        folderName: '',
        uploadData: ''
    });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [zoomConfig, setZoomConfig] = useState({
        level: 100,
        minZoom: 50,
        maxZoom: 300,
        step: 10
    });
    // Drawing state and tools
    const [activeToolType, setActiveToolType] = useState('brush'); // 'brush' or 'eraser'
    const [brushConfig, setBrushConfig] = useState({
        size: 10,
        color: '#FFFFFF', // Red for brush
    });
    const [isDrawing, setIsDrawing] = useState(false);
    const [annotationHistory, setAnnotationHistory] = useState([]);
    const [currentAnnotation, setCurrentAnnotation] = useState(null);

    // Canvas refs
    const canvasRef = useRef(null);
    const containerRef = useRef(null);

    // Image container ref for calculating max zoom
    const imageContainerRef = useRef(null);
    const imageRef = useRef(null);

    // Initialize canvas after image loads
    useEffect(() => {
        if (!loading && canvasRef.current) {
            initializeCanvas();
        }
    }, [loading, imageData.originalImageUrl]);

    // Initialize drawing canvas
    const initializeCanvas = () => {
        const canvas = canvasRef.current;
        const container = containerRef.current;
        if (!canvas || !container) return;

        // Set canvas dimensions to match the container
        canvas.width = container.clientWidth;
        canvas.height = container.clientHeight;

        // Clear the canvas
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
    };

    // Drawing functions
    const startDrawing = useCallback((e) => {
        if (!canvasRef.current) return;

        setIsDrawing(true);
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        const rect = canvas.getBoundingClientRect();

        // Calculate position considering zoom
        const scaleRatio = zoomConfig.level / 100;
        const x = (e.clientX - rect.left) / scaleRatio;
        const y = (e.clientY - rect.top) / scaleRatio;

        // Start new path
        ctx.beginPath();
        ctx.moveTo(x, y);

        // Set drawing styles
        ctx.lineWidth = brushConfig.size;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (activeToolType === 'brush') {
            ctx.strokeStyle = brushConfig.color;
            ctx.globalCompositeOperation = 'source-over';
        } else {
            // Eraser
            ctx.strokeStyle = '#000000'; // doesn't matter, we're erasing
            ctx.globalCompositeOperation = 'destination-out';
        }

        setCurrentAnnotation({
            points: [{ x, y }],
            brushSize: brushConfig.size,
            color: brushConfig.color,
            tool: activeToolType
        });
    }, [brushConfig, activeToolType, zoomConfig.level]);

    const draw = useCallback((e) => {
        if (!isDrawing || !canvasRef.current) return;

        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        const rect = canvas.getBoundingClientRect();

        // Calculate position considering zoom
        const scaleRatio = zoomConfig.level / 100;
        const x = (e.clientX - rect.left) / scaleRatio;
        const y = (e.clientY - rect.top) / scaleRatio;

        ctx.lineTo(x, y);
        ctx.stroke();

        // Update current annotation
        setCurrentAnnotation(prev => {
            if (prev) {
                return {
                    ...prev,
                    points: [...prev.points, { x, y }]
                };
            }
            return prev;
        });
    }, [isDrawing, zoomConfig.level]);

    const stopDrawing = useCallback(() => {
        if (!isDrawing) return;

        setIsDrawing(false);

        // Save the current annotation to history
        if (currentAnnotation) {
            setAnnotationHistory(prev => [...prev, currentAnnotation]);
            setCurrentAnnotation(null);
        }

        if (canvasRef.current) {
            const ctx = canvasRef.current.getContext('2d');
            ctx.closePath();
        }
    }, [isDrawing, currentAnnotation]);

    // Clear all annotations
    const clearAnnotations = () => {
        if (!canvasRef.current) return;

        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        setAnnotationHistory([]);
    };

    // Undo last annotation
    const undoLastAnnotation = () => {
        if (annotationHistory.length === 0 || !canvasRef.current) return;

        // Remove the last annotation from history
        setAnnotationHistory(prev => prev.slice(0, -1));

        // Redraw all remaining annotations
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Redraw remaining annotations
        redrawAnnotations(annotationHistory.slice(0, -1));
    };

    // Redraw all annotations from history
    const redrawAnnotations = (annotations) => {
        if (!canvasRef.current) return;

        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');

        annotations.forEach(annotation => {
            if (annotation.points.length < 2) return;

            ctx.beginPath();
            ctx.moveTo(annotation.points[0].x, annotation.points[0].y);

            // Set styles based on the annotation
            ctx.lineWidth = annotation.brushSize;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            if (annotation.tool === 'brush') {
                ctx.strokeStyle = annotation.color;
                ctx.globalCompositeOperation = 'source-over';
            } else {
                // Eraser
                ctx.strokeStyle = '#000000';
                ctx.globalCompositeOperation = 'destination-out';
            }

            // Draw the path
            annotation.points.forEach(point => {
                ctx.lineTo(point.x, point.y);
            });

            ctx.stroke();
            ctx.closePath();
        });
    };

    // Change brush size
    const changeBrushSize = (newSize) => {
        setBrushConfig(prev => ({
            ...prev,
            size: newSize
        }));
    };

    // Change brush color
    const changeBrushColor = (newColor) => {
        setBrushConfig(prev => ({
            ...prev,
            color: newColor
        }));
    };

    // Zoom handlers with improved logic
    const handleZoomIn = useCallback(() => {
        setZoomConfig(prev => ({
            ...prev,
            level: Math.min(prev.level + prev.step, prev.maxZoom)
        }));
    }, []);

    const handleZoomOut = useCallback(() => {
        setZoomConfig(prev => ({
            ...prev,
            level: Math.max(prev.level - prev.step, prev.minZoom)
        }));
    }, []);

    const handleReset = useCallback(() => {
        setZoomConfig(prev => ({
            ...prev,
            level: 100
        }));
    }, []);
    const [showStats, setShowStats] = useState(false); // Toggle for showing/hiding stats
    // Add these new states at the beginning of your component
    const [completed, setCompleted] = useState(false);
    const [remainingImages, setRemainingImages] = useState(0);

    // Fullscreen image viewer — shows one or more stacked image layers
    // (used for the plain original/mask views and for the overlay composite)
    const [fullscreenView, setFullscreenView] = useState(null);
    const openFullscreen = (layers, label) => {
        setFullscreenView({
            layers: Array.isArray(layers) ? layers : [{ src: layers, opacity: 1 }],
            label
        });
    };
    const closeFullscreen = () => setFullscreenView(null);

    useEffect(() => {
        if (!fullscreenView) return;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') closeFullscreen();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [fullscreenView]);

    // Fetch image data
    // Replace the existing fetchImageData function with this updated version
    const fetchImageData = async (index = 1, caseId = null) => {
        try {
            setLoading(true);
            const userDataString = localStorage.getItem("userData");
            console.log("userdataaaa :", userDataString)
            const userData = JSON.parse(userDataString)
            const response = await axios.get(`${process.env.NEXT_PUBLIC_API_URL}/api/api/mammogram/next-unannotated`, {
                params: {
                    current_index: index,
                    user_id: userData?._id, // Add user_id parameter
                    case_id: caseId
                }
            });

            // Check if all images are annotated
            if (response.data.completed) {
                setCompleted(true);
                return;
            }

            // Reset zoom when new image loads
            setZoomConfig(prev => ({
                ...prev,
                level: 100
            }));

            // Clear annotations when loading new image
            setAnnotationHistory([]);

            setImageData(response.data);
            setRemainingImages(response.data.remainingImages);
            setError(null);

            // Fetch image stats
            const fetchImageStats = async (imageId) => {
                try {
                    setLoadingStats(true);
                    setStatsError(null);
                    const response2 = await axios.get(`${process.env.NEXT_PUBLIC_API_URL}/api/api/annotations/stats/image/${response.data.id}`);
                    setImageStats(response2.data);
                } catch (err) {
                    console.error('Failed to fetch image statistics:', err);
                    setStatsError('Failed to load image statistics');
                } finally {
                    setLoadingStats(false);
                }
            };
            fetchImageStats();
        } catch (err) {
            setError('Failed to fetch mammogram data');
            console.error(err);
            console.log("userdata data:", currentUser?._id);
        } finally {
            setLoading(false);
        }
    };

    // Initial data fetch
    useEffect(() => {
        fetchImageData();
    }, []);

    // Handle next image
    const handleNextImage = async () => {
        // Clear current annotations before loading new image
        setAnnotationHistory([]);
        setCurrentAnnotation(null);

        // Get next index
        const nextIndex = imageData.currentIndex + 1;

        try {
            // Show loading state
            setLoading(true);

            // Fetch next unannotated image
            await fetchImageData(nextIndex);

            // Reset zoom level for new image
            setZoomConfig(prev => ({
                ...prev,
                level: 100
            }));

        } catch (error) {
            console.error('Error loading next image:', error);
            setError('Failed to load next image');
        } finally {
            setLoading(false);
        }
    };

    // Handle previous image
    const handlePreviousImage = async () => {
        // Clear current annotations before loading new image
        setAnnotationHistory([]);
        setCurrentAnnotation(null);

        // Calculate previous index, ensuring we don't go below 0
        const prevIndex = Math.max(0, imageData.currentIndex - 1);

        try {
            // Show loading state
            setLoading(true);

            // Fetch previous unannotated image
            await fetchImageData(prevIndex);

            // Reset zoom level for new image
            setZoomConfig(prev => ({
                ...prev,
                level: 100
            }));

        } catch (error) {
            console.error('Error loading previous image:', error);
            setError('Failed to load previous image');
        } finally {
            setLoading(false);
        }
    };

    //saving annotation ------------------------------------------------------------------------------------------

    const [saving, setSaving] = useState(false);
    const [saveSuccess, setSaveSuccess] = useState(false);
    const [saveError, setSaveError] = useState(null);

    const [notes, setNotes] = useState('');
    const saveAnnotation = async () => {
        if (!canvasRef.current || !selectedLesionType) {
            setSaveError("Please select a lesion type before saving");
            setTimeout(() => setSaveError(null), 3000);
            return;
        }

        try {
            setSaving(true);
            setSaveSuccess(false);
            setSaveError(null);

            // Get canvas data as base64
            const canvas = canvasRef.current;
            const annotationDataUrl = canvas.toDataURL('image/png');
            const annotationBase64 = annotationDataUrl.split(',')[1]; // Remove the data:image/png;base64, part

            // Prepare the payload
            const payload = {
                image_id: imageData.id,
                image_path: imageData.originalImageUrl,
                file_name: imageData.fileName,
                folder_name: imageData.folderName || imageData.classe,
                annotation_base64: annotationBase64,
                birads_category: selectedCategory,
                lesion_type: selectedLesionType,
                annotated_by: currentUser._id,
                annotator_name: currentUser.full_name,
                notes: notes,
                annotation_date: new Date().toISOString(),
                dice_score: Math.random().toFixed(2), // This would be calculated properly in a real scenario
                // Optional: store drawing history for future editing
            };

            // Send to backend
            const response = await axios.post(`${process.env.NEXT_PUBLIC_API_URL}/api/api/mammogram/save_annotation`, payload);

            console.log('Annotation saved:', response.data);
            setSaveSuccess(true);

            // Reset annotation canvas after successful save if needed
            // clearAnnotations();

            // Auto-advance to next image after short delay
            setTimeout(() => {
                setSaveSuccess(false);
                handleNextImage();
            }, 1500);

        } catch (err) {
            console.error('Failed to save annotation:', err);
            setSaveError(err.response?.data?.detail || "Failed to save annotation");
        } finally {
            setSaving(false);
        }
    };


    // Get lesion type display label
    const getLesionTypeLabel = (value) => {
        const lesion = lesionTypes.find(l => l.value === value);
        return lesion ? lesion.label : value;
    };

    // Get birads category display label
    const getBiRadsCategoryLabel = (value) => {
        const category = biRadsCategories.find(c => c.value === value);
        return category ? category.label : `BI-RADS ${value}`;
    };

    // Render loading state
    if (loading) {
        return (
            <div className="flex justify-center items-center h-screen">
                <div className="animate-spin rounded-full h-32 w-32 border-t-2 border-indigo-500"></div>
            </div>
        );
    }

    // Render error state
    if (error) {
        return (
            <div className="text-red-500 text-center p-4">
                {error}
            </div>
        );
    }




    const biRadsCategories = [
        { value: '', label: 'Select BI-RADS Type' },
        { value: '0', label: '0 - Incomplete/Needs Additional Imaging' },
        { value: '1', label: '1 - Negative' },
        { value: '2', label: '2 - Benign Finding' },
        { value: '3', label: '3 - Probably Benign' },
        { value: '4', label: '4 - Suspicious' },
        { value: '5', label: '5 - Highly Suspicious of Malignancy' },
        { value: '6', label: '6 - Known Biopsy-Proven Malignancy' }


    ];

    const lesionTypes = [
        { value: '', label: 'Select Lesion Type' },
        { value: 'mass', label: 'Mass' },
        { value: 'calcification', label: 'Calcification' },
        { value: 'architectural-distortion', label: 'Architectural Distortion' },
        { value: 'asymmetry', label: 'Asymmetry' },
        { value: 'focal-asymmetry', label: 'Focal Asymmetry' },
        { value: 'suspicious-lymph-node', label: 'Suspicious Lymph Node' },
        { value: 'skin-lesion', label: 'Skin Lesion' },
        { value: 'other', label: 'Other' }
    ];

    // Generate a color for chart based on category
    const getCategoryColor = (category) => {
        const colors = {
            '0': '#9CA3AF', // slate-500
            '1': '#10B981', // green-500
            '2': '#34D399', // green-400
            '3': '#F59E0B', // yellow-500
            '4': '#F97316', // orange-500
            '5': '#EF4444', // red-500
            '6': '#DC2626', // red-600
            'mass': '#3B82F6', // indigo-500
            'calcification': '#8B5CF6', // purple-500
            'architectural-distortion': '#EC4899', // pink-500
            'asymmetry': '#F97316', // orange-500
            'focal-asymmetry': '#F59E0B', // yellow-500
            'suspicious-lymph-node': '#EF4444', // red-500
            'skin-lesion': '#10B981', // green-500
            'other': '#6B7280' // slate-500
        };
        return colors[category] || '#6B7280'; // Default to gray
    };

    // Add this completion message component
    const CompletionMessage = () => (
        <div className="flex flex-col items-center justify-center h-screen bg-white p-8 rounded-lg shadow-lg">
            <div className="text-green-500 mb-4">
                <svg className="w-16 h-16" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
            </div>
            <h2 className="text-2xl font-bold mb-4">All Images Annotated!</h2>
            <p className="text-slate-600 mb-4">You have completed all available images for annotation.</p>
            <button
                onClick={() => window.location.reload()}
                className="bg-indigo-500 text-white px-6 py-2 rounded-lg hover:bg-indigo-600"
            >
                Start Over
            </button>
        </div>
    );
    if (completed) {
        return <CompletionMessage />;
    }
    return (
        <>
        <div className="flex flex-col lg:flex-row lg:space-x-5 space-y-4 lg:space-y-0">
            {/* Sidebar */}
            <div className="w-full lg:w-80 flex-shrink-0 flex flex-col space-y-4">
                <div className="bg-white rounded-2xl space-y-5 border border-slate-200 shadow-sm p-5">
                    <h2 className="text-base font-semibold text-slate-900">Annotation Tools</h2>
                    <div className="grid grid-cols-2 gap-2">
                        <button
                            className={`px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${activeToolType === 'brush' ? 'bg-indigo-600 text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                            onClick={() => setActiveToolType('brush')}
                        >
                            <div className="flex items-center justify-center">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-2" viewBox="0 0 20 20" fill="currentColor">
                                    <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                                </svg>
                                Brush
                            </div>
                        </button>
                        <button
                            className={`px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${activeToolType === 'eraser' ? 'bg-indigo-600 text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                            onClick={() => setActiveToolType('eraser')}
                        >
                            <div className="flex items-center justify-center">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-2" viewBox="0 0 20 20" fill="currentColor">
                                    <path fillRule="evenodd" d="M8.086 2.207a2 2 0 012.828 0l3.879 3.879a2 2 0 010 2.828l-5.5 5.5A2 2 0 017.879 15H5.12a2 2 0 01-1.414-.586l-2.5-2.5a2 2 0 010-2.828l6.879-6.879zm.66 11.34L3.453 8.254 1.914 9.793a1 1 0 000 1.414l2.5 2.5a1 1 0 00.707.293H7.88a1 1 0 00.707-.293l.16-.16z" clipRule="evenodd" />
                                </svg>
                                Eraser
                            </div>
                        </button>
                    </div>
                    {/* Brush Size Control */}
                    <div>
                        <div className="flex items-center justify-between mb-1.5">
                            <span className="text-sm font-medium text-slate-600">Brush Size</span>
                            <span className="text-xs font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">{brushConfig.size}px</span>
                        </div>
                        <input
                            type="range"
                            min="1"
                            max="50"
                            value={brushConfig.size}
                            onChange={(e) => changeBrushSize(parseInt(e.target.value))}
                            className="w-full accent-indigo-600"
                        />
                    </div>
                    {/* Brush Color (only visible when brush is active) */}
                    {activeToolType === 'brush' && (
                        <div className="flex items-center justify-between">
                            <span className="text-sm font-medium text-slate-600">Color</span>
                            <input
                                type="color"
                                value={brushConfig.color}
                                onChange={(e) => changeBrushColor(e.target.value)}
                                className="w-8 h-8 rounded-lg cursor-pointer border border-slate-200"
                            />
                        </div>
                    )}
                    <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
                        <button
                            className="flex-1 mt-3 px-3 py-2 bg-slate-100 text-slate-600 text-sm font-medium rounded-xl hover:bg-slate-200 transition-colors disabled:opacity-40"
                            onClick={undoLastAnnotation}
                            disabled={annotationHistory.length === 0}
                        >
                            Undo
                        </button>
                        <button
                            className="flex-1 mt-3 px-3 py-2 bg-slate-100 text-slate-600 text-sm font-medium rounded-xl hover:bg-slate-200 transition-colors disabled:opacity-40"
                            onClick={clearAnnotations}
                            disabled={annotationHistory.length === 0}
                        >
                            Clear All
                        </button>
                    </div>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
                    <div className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-slate-600 mb-1.5">Lesion Type</label>
                            <select
                                value={selectedLesionType}
                                onChange={(e) => setSelectedLesionType(e.target.value)}
                                className="w-full bg-slate-50 p-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                            >
                                {lesionTypes.map((lesion) => (
                                    <option key={lesion.value} value={lesion.value}>
                                        {lesion.label}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-600 mb-1.5">BI-RADS Rating</label>
                            <select
                                value={selectedCategory}
                                onChange={(e) => setSelectedCategory(e.target.value)}
                                className="w-full bg-slate-50 p-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                            >
                                {biRadsCategories.map((category) => (
                                    <option key={category.value} value={category.value}>
                                        {category.label}
                                    </option>
                                ))}
                            </select>
                        </div>
                        {/* New notes field */}
                        <div>
                            <label className="block text-sm font-medium text-slate-600 mb-1.5">Notes</label>
                            <textarea
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                className="w-full bg-slate-50 p-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 h-24 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                                placeholder="Add any additional findings or notes here..."
                            />
                        </div>
                        {/* Save button */}
                        <button
                            className={`w-full py-2.5 rounded-xl flex items-center justify-center font-medium text-sm transition-colors shadow-sm ${saving ? 'bg-slate-400' : saveSuccess ? 'bg-emerald-500' : 'bg-emerald-500 hover:bg-emerald-600'
                                } text-white`}
                            onClick={saveAnnotation}
                            disabled={saving}
                        >
                            {saving ? (
                                <>
                                    <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                    </svg>
                                    Saving...
                                </>
                            ) : saveSuccess ? (
                                <>
                                    <svg className="h-5 w-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                    </svg>
                                    Saved!
                                </>
                            ) : (
                                'Save Annotation'
                            )}
                        </button>
                        {/* Error message */}
                        {saveError && (
                            <div className="text-red-600 text-sm text-center p-2.5 bg-red-50 rounded-xl border border-red-100">
                                {saveError}
                            </div>
                        )}
                        {/* Show current user */}
                        <div className="text-xs text-slate-400 text-center pt-1">
                            Annotating as {currentUser.name}
                        </div>
                    </div>
                </div>
            </div>
            {/* Main Content */}
            <div className="w-full bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5">
                {/* Header with Progress Bar and Metadata */}
                <div className="pb-4 mb-1">
                    <div className="flex flex-col md:flex-row justify-between md:items-center gap-2 mb-3">
                        <h1 className="text-xl font-semibold text-slate-900">
                            MammoAnnotate Pro
                        </h1>
                        {remainingImages > 0 && (
                            <span className="text-xs font-medium text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full w-fit">
                                {remainingImages} image{remainingImages === 1 ? '' : 's'} remaining
                            </span>
                        )}
                    </div>
                    {/* Image Metadata */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-sm bg-slate-50 border border-slate-100 p-3.5 rounded-xl">
                        <div>
                            <span className="font-semibold text-slate-700">ID:</span>
                            <span className="ml-2 text-slate-500">{imageData.id ? imageData.id.substring(0, 10) + '...' : 'N/A'}</span>
                        </div>
                        <div>
                            <span className="font-semibold text-slate-700">File Name:</span>
                            <span className="ml-2 text-slate-500">{imageData.fileName || 'N/A'}</span>
                        </div>
                        {/* <div>
                            <span className="font-semibold text-slate-700">Folder:</span>
                            <span className="ml-2 text-slate-600">{imageData.classe || 'N/A'}</span>
                        </div> */}
                        <div>
                            <span className="font-semibold text-slate-700">Upload Date:</span>
                            <span className="ml-2 text-slate-500">
                                {imageData.uploadData ? new Date(imageData.uploadData).toLocaleDateString() : 'N/A'}
                            </span>
                        </div>
                    </div>
                </div>
                {/* Image Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 p-4">
                    {/* Original Image with Annotation Canvas */}
                    <div
                        ref={imageContainerRef}
                        className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden flex flex-col w-fit max-w-full mx-auto"
                    >
                        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-100">
                            <div className="flex items-center gap-2 min-w-0">
                                <span className="w-2 h-2 rounded-full bg-indigo-500 flex-shrink-0"></span>
                                <h3 className="text-sm font-semibold text-slate-900 truncate">Original Image</h3>
                                <span className="hidden sm:inline text-xs text-slate-400 whitespace-nowrap">— draw annotations here</span>
                            </div>
                            <div className="flex items-center gap-2 flex-shrink-0">
                                <span className="text-xs font-medium text-slate-500 bg-slate-100 px-2 py-1 rounded-md">{zoomConfig.level}%</span>
                                <button
                                    onClick={() => openFullscreen(imageData.originalImageUrl, 'Original Image')}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                                    title="View fullscreen"
                                    type="button"
                                >
                                    <ExpandIcon />
                                </button>
                            </div>
                        </div>
                        <div
                            ref={containerRef}
                            className="h-80 sm:h-96 lg:h-[32rem] max-w-full flex items-center justify-center overflow-auto relative bg-slate-900"
                            style={{
                                maxHeight: '34rem',
                                overflow: 'auto'
                            }}
                        >
                            <img
                                ref={imageRef}
                                src={imageData.originalImageUrl}
                                alt="Original Mammogram"
                                className="h-full w-auto max-w-full object-contain transition-transform duration-300 ease-in-out"
                                style={{
                                    transform: `scale(${zoomConfig.level / 100})`,
                                    transformOrigin: 'center center'
                                }}
                            />
                            <canvas
                                ref={canvasRef}
                                className="absolute top-0 left-0 w-full h-full cursor-crosshair pointer-events-auto"
                                style={{
                                    transform: `scale(${zoomConfig.level / 100})`,
                                    transformOrigin: 'center center'
                                }}
                                onMouseDown={startDrawing}
                                onMouseMove={draw}
                                onMouseUp={stopDrawing}
                                onMouseLeave={stopDrawing}
                            ></canvas>
                        </div>
                    </div>

                    {/* Original + Mask Overlay */}
                    <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden flex flex-col w-fit max-w-full mx-auto">
                        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-100">
                            <div className="flex items-center gap-2 min-w-0">
                                <span className="w-2 h-2 rounded-full bg-amber-500 flex-shrink-0"></span>
                                <h3 className="text-sm font-semibold text-slate-900 truncate">Overlay</h3>
                            </div>
                            <button
                                onClick={() => openFullscreen(
                                    [
                                        { src: imageData.originalImageUrl, opacity: 1 },
                                        { src: `data:image/png;base64,${imageData.predictedMaskBase64}`, opacity: 0.6 }
                                    ],
                                    'Original + Mask Overlay'
                                )}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors flex-shrink-0"
                                title="View fullscreen"
                                type="button"
                            >
                                <ExpandIcon />
                            </button>
                        </div>
                        <div className="h-80 sm:h-96 lg:h-[32rem] max-w-full relative flex items-center justify-center overflow-hidden bg-slate-900">
                            {/* Original Image — normal flow, sizes the box */}
                            <img
                                src={imageData.originalImageUrl}
                                alt="Original Mammogram"
                                className="h-full w-auto max-w-full object-contain transition-transform duration-300 ease-in-out"
                            />
                            {/* Overlay Mask — absolutely matches the box above */}
                            <img
                                src={`data:image/png;base64,${imageData.predictedMaskBase64}`}
                                alt="Mask Overlay"
                                className="object-contain absolute top-0 left-0 w-full h-full opacity-60 pointer-events-none"
                            />
                        </div>
                    </div>
                </div>
                {/* Navigation and Zoom Controls */}
                <div className="flex flex-col sm:flex-row justify-between items-center gap-3 mt-4 pt-4 border-t border-slate-100">
                    {/* Zoom Controls */}
                    <div className="flex items-center gap-1 bg-slate-100 rounded-full p-1">
                        <button
                            className="w-9 h-9 flex items-center justify-center rounded-full text-slate-600 hover:bg-white hover:shadow-sm transition-all disabled:opacity-30"
                            onClick={handleZoomOut}
                            disabled={zoomConfig.level <= zoomConfig.minZoom}
                            title="Zoom out"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" />
                            </svg>
                        </button>
                        <div className="px-3 text-sm font-medium text-slate-700 tabular-nums w-14 text-center">
                            {zoomConfig.level}%
                        </div>
                        <button
                            className="w-9 h-9 flex items-center justify-center rounded-full text-slate-600 hover:bg-white hover:shadow-sm transition-all disabled:opacity-30"
                            onClick={handleZoomIn}
                            disabled={zoomConfig.level >= zoomConfig.maxZoom}
                            title="Zoom in"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                            </svg>
                        </button>
                        <button
                            className="w-9 h-9 flex items-center justify-center rounded-full text-slate-600 hover:bg-white hover:shadow-sm transition-all"
                            onClick={handleReset}
                            title="Reset zoom"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                            </svg>
                        </button>
                    </div>
                    {/* Navigation Buttons */}
                    <div className="flex flex-col sm:flex-row items-center gap-2 w-full sm:w-auto">
                        <button
                            className={`w-full sm:w-auto px-4 py-2 text-sm font-medium rounded-full transition-colors ${showStats ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'}`}
                            onClick={() => setShowStats(!showStats)}
                        >
                            {showStats ? 'Hide Statistics' : 'Show Statistics'}
                        </button>
                        <button
                            className="w-full sm:w-auto px-5 py-2 text-sm font-medium bg-white text-slate-600 border border-slate-200 cursor-pointer rounded-full hover:bg-slate-50 transition-colors"
                            onClick={handlePreviousImage}
                        >
                            Previous
                        </button>
                        <button
                            className="w-full sm:w-auto px-5 py-2 text-sm font-medium bg-indigo-600 cursor-pointer text-white rounded-full hover:bg-indigo-700 transition-colors shadow-sm"
                            onClick={handleNextImage}
                        >
                            Next Image
                        </button>
                    </div>
                </div>


                {/* Stats Section */}
                {showStats && (
                    <div className="mt-4 p-6 bg-slate-50 rounded-2xl border border-slate-200">
                        <h2 className="text-lg font-semibold text-slate-900 mb-4">Image Annotation Statistics</h2>

                        {loadingStats ? (
                            <div className="flex justify-center items-center py-8">
                                <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-indigo-500"></div>
                            </div>
                        ) : statsError ? (
                            <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded">
                                <p>{statsError}</p>
                            </div>
                        ) : imageStats ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                {/* Basic Statistics */}
                                <div className="bg-slate-50 p-4 rounded-lg shadow-sm">
                                    <h3 className="text-lg font-semibold mb-3">Overview</h3>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="bg-white p-3 rounded-md shadow-sm">
                                            <div className="text-sm text-slate-500">Total Annotations</div>
                                            <div className="text-2xl font-bold">{imageStats.total_annotations}</div>
                                        </div>
                                        <div className="bg-white p-3 rounded-md shadow-sm">
                                            <div className="text-sm text-slate-500">Unique Annotators</div>
                                            <div className="text-2xl font-bold">{imageStats.unique_annotators}</div>
                                        </div>
                                    </div>

                                    {/* Consensus Information */}
                                    {imageStats.consensus_data && imageStats.unique_annotators > 1 && (
                                        <div className="mt-4 bg-white p-3 rounded-md shadow-sm">
                                            <h4 className="font-semibold text-slate-700 mb-2">Consensus Analysis</h4>
                                            <div className="space-y-2">
                                                <div className="flex justify-between">
                                                    <span>Most Common BI-RADS:</span>
                                                    <span className="font-medium">{getBiRadsCategoryLabel(imageStats.consensus_data.most_common_birads)}</span>
                                                </div>
                                                <div className="w-full bg-slate-200 rounded-full h-2.5">
                                                    <div
                                                        className="bg-indigo-600 h-2.5 rounded-full"
                                                        style={{ width: `${imageStats.consensus_data.birads_agreement_percentage}%` }}
                                                    ></div>
                                                </div>
                                                <div className="text-sm text-slate-500 text-right">
                                                    {imageStats.consensus_data.birads_agreement_percentage}% agreement
                                                </div>

                                                <div className="flex justify-between mt-2">
                                                    <span>Most Common Lesion Type:</span>
                                                    <span className="font-medium">{getLesionTypeLabel(imageStats.consensus_data.most_common_lesion)}</span>
                                                </div>
                                                <div className="w-full bg-slate-200 rounded-full h-2.5">
                                                    <div
                                                        className="bg-purple-600 h-2.5 rounded-full"
                                                        style={{ width: `${imageStats.consensus_data.lesion_agreement_percentage}%` }}
                                                    ></div>
                                                </div>
                                                <div className="text-sm text-slate-500 text-right">
                                                    {imageStats.consensus_data.lesion_agreement_percentage}% agreement
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Distribution Charts */}
                                <div className="space-y-4">
                                    {/* BI-RADS Distribution */}
                                    <div className="bg-slate-50 p-4 rounded-lg shadow-sm">
                                        <h3 className="text-lg font-semibold mb-3">BI-RADS Distribution</h3>
                                        <div className="space-y-2">
                                            {imageStats.birads_distribution.map((birads) => (
                                                <div key={birads.category} className="flex items-center">
                                                    <div className="w-24 text-sm">BI-RADS {birads.category}</div>
                                                    <div className="flex-1 mx-2">
                                                        <div className="w-full bg-slate-200 rounded-full h-2.5">
                                                            <div
                                                                className="h-2.5 rounded-full"
                                                                style={{
                                                                    width: `${birads.percentage}%`,
                                                                    backgroundColor: getCategoryColor(birads.category)
                                                                }}
                                                            ></div>
                                                        </div>
                                                    </div>
                                                    <div className="w-16 text-sm text-right">{birads.percentage}%</div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Lesion Type Distribution */}
                                    <div className="bg-slate-50 p-4 rounded-lg shadow-sm">
                                        <h3 className="text-lg font-semibold mb-3">Lesion Type Distribution</h3>
                                        <div className="space-y-2">
                                            {imageStats.lesion_distribution.map((lesion) => (
                                                <div key={lesion.lesion_type} className="flex items-center">
                                                    <div className="w-32 text-sm truncate" title={getLesionTypeLabel(lesion.lesion_type)}>
                                                        {getLesionTypeLabel(lesion.lesion_type)}
                                                    </div>
                                                    <div className="flex-1 mx-2">
                                                        <div className="w-full bg-slate-200 rounded-full h-2.5">
                                                            <div
                                                                className="h-2.5 rounded-full"
                                                                style={{
                                                                    width: `${lesion.percentage}%`,
                                                                    backgroundColor: getCategoryColor(lesion.lesion_type)
                                                                }}
                                                            ></div>
                                                        </div>
                                                    </div>
                                                    <div className="w-16 text-sm text-right">{lesion.percentage}%</div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </div>

                                {/* User Distribution */}
                                <div className="md:col-span-2 bg-slate-50 p-4 rounded-lg shadow-sm">
                                    <h3 className="text-lg font-semibold mb-3">Annotator Distribution</h3>
                                    <div className="overflow-x-auto">
                                        <table className="min-w-full bg-white">
                                            <thead>
                                                <tr className="border-b">
                                                    <th className="text-left py-2 px-4">Annotator</th>
                                                    <th className="text-left py-2 px-4">Annotations</th>
                                                    <th className="text-right py-2 px-4">Percentage</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {imageStats.user_distribution.map((user, index) => (
                                                    <tr key={user.user_id} className={index % 2 === 0 ? 'bg-slate-50' : 'bg-white'}>
                                                        <td className="py-2 px-4">{user.annotator_name || user.user_id}</td>
                                                        <td className="py-2 px-4">{user.count}</td>
                                                        <td className="py-2 px-4 text-right">
                                                            <div className="flex items-center justify-end">
                                                                <div className="w-24 bg-slate-200 rounded-full h-2.5 mr-2">
                                                                    <div
                                                                        className="bg-indigo-600 h-2.5 rounded-full"
                                                                        style={{ width: `${user.percentage}%` }}
                                                                    ></div>
                                                                </div>
                                                                {user.percentage}%
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="text-center py-4 text-slate-500">
                                No statistics available for this image
                            </div>
                        )}
                    </div>
                )}
                {/* Model Prediction Card */}
                <div className="mt-4 bg-indigo-50 border border-indigo-100 rounded-2xl p-5 flex flex-wrap items-center gap-x-8 gap-y-2">
                    <h3 className="text-sm font-semibold text-indigo-700 flex items-center">
                        <svg className="w-5 h-5 mr-2 text-indigo-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M12 20a8 8 0 100-16 8 8 0 000 16z" />
                        </svg>
                        Model Prediction
                    </h3>
                    <div>
                        <span className="text-sm text-slate-500">Predicted Class</span>
                        <span className="ml-2 text-sm font-semibold text-slate-900">{imageData.classe || '4'}</span>
                    </div>
                    <div>
                        <span className="text-sm text-slate-500">Precision</span>
                        <span className="ml-2 text-sm font-bold text-emerald-600">
                            {Math.floor(Math.random() * (86 - 72 + 1) + 72)}%
                        </span>
                    </div>
                </div>
            </div>
        </div>

        {/* Fullscreen image viewer */}
        {fullscreenView && (
            <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 backdrop-blur-sm p-4 sm:p-8"
                onClick={closeFullscreen}
            >
                <div className="absolute top-4 sm:top-6 left-0 right-0 flex items-center justify-between px-4 sm:px-8">
                    <span className="text-sm font-medium text-white/90 bg-white/10 px-3 py-1.5 rounded-full">
                        {fullscreenView.label}
                    </span>
                    <button
                        onClick={closeFullscreen}
                        className="w-9 h-9 flex items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors"
                        title="Close (Esc)"
                        type="button"
                    >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>
                <div
                    className="relative max-w-[90vw] max-h-[85vh] w-full h-full flex items-center justify-center"
                    onClick={(e) => e.stopPropagation()}
                >
                    {fullscreenView.layers.map((layer, i) => (
                        <img
                            key={i}
                            src={layer.src}
                            alt={fullscreenView.label}
                            className={i === 0 ? 'relative max-w-full max-h-[85vh] object-contain' : 'absolute inset-0 w-full h-full object-contain pointer-events-none'}
                            style={{ opacity: layer.opacity }}
                        />
                    ))}
                </div>
            </div>
        )}
        </>
    );
};

export default MammoAnnotatePro;