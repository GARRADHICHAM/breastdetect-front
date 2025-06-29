import dynamic from 'next/dynamic';
import Layout from '../components/Layout';

const ImageUploader = dynamic(() => import('../components/ImageUploader'), { ssr: false });

export default function Segmentation() {
    // Sample case data
    const caseData = {
        id: 'MCP-2024-4872',
        patientAge: 54,
        date: '03/02/2025'
    };

    return (
        <Layout>
            <ImageUploader />
        </Layout>
    );
}